import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";
import type { Dispatcher } from "#bot/io/chat/dispatch.ts";
import type { PipelineRunner } from "#bot/io/pipeline-run.ts";
import type { Update } from "#shared/telegram/telegram-client.ts";


const POLL_RETRY_MS = 10000;
const NOW = 1_000_000;

const configured = new ConfigInstanceStub();
const logger = new LoggerStub();
const sleeping = new SleepStub();
const telegram = new TelegramClientStub();

const sendDailyReportIfDueSpy = vi.fn();
const checkMailSpy = vi.fn();
const watchReadyToApproveSpy = vi.fn();
const dueChecksSpy = vi.fn();
const startingScheduleSpy = vi.fn();

vi.mock("#shared/config/config-instance.ts", () => configured.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/timing/sleep.ts", () => sleeping.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#digest/daily.ts", () => ({ sendDailyReportIfDue: () => sendDailyReportIfDueSpy() }));

vi.mock("#mail/mailmon.ts", () => ({ checkMail: () => checkMailSpy() }));

vi.mock("#bot/io/chat/flows.ts", () => ({ watchReadyToApprove: () => watchReadyToApproveSpy() }));

vi.mock("#bot/domain/check-schedule.ts", () => ({
  dueChecks: (schedule: unknown, now: number, intervals: unknown) =>
    dueChecksSpy(schedule, now, intervals),
  startingSchedule: (now: number, intervals: unknown) => startingScheduleSpy(now, intervals),
}));

const { createScheduler } = await import("#bot/io/scheduler.ts");

const alerts = {
  alert: vi.fn(),
  noteSuccess: vi.fn(),
  noteFailure: vi.fn(),
} as unknown as Alerts;

const dispatcher = { handle: vi.fn() } as unknown as Dispatcher;

const pipeline = { isRunning: vi.fn(), start: vi.fn() } as unknown as PipelineRunner;

const update = (updateId: number): Update => ({ update_id: updateId }) as Update;

const scheduler = (now: () => number = () => NOW) =>
  createScheduler({ alerts, dispatcher, pipeline, now });

const nothingDue = { board: false, mail: false, pipeline: false };

describe("createScheduler()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [] });
    sleeping.sleepSpy.mockResolvedValue(undefined);
    startingScheduleSpy.mockReturnValue({ board: 0, mail: 0, pipeline: 0 });
    dueChecksSpy.mockReturnValue(nothingDue);
    sendDailyReportIfDueSpy.mockResolvedValue(undefined);
    checkMailSpy.mockResolvedValue(undefined);
    watchReadyToApproveSpy.mockResolvedValue(undefined);
    vi.mocked(dispatcher.handle).mockResolvedValue(undefined);
    vi.mocked(alerts.noteFailure).mockResolvedValue(undefined);
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#bot/io/scheduler.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("listener");
  });

  it("should date the schedule from the moment it was built", () => {
    scheduler(() => NOW);

    expect(startingScheduleSpy).toHaveBeenCalledWith(NOW, expect.anything());
  });

  it("should start the schedule on the intervals the settings gave, not on built-in ones", () => {
    scheduler(() => NOW);

    expect(startingScheduleSpy).toHaveBeenCalledWith(NOW, {
      boardMinutes: 1,
      mailMinutes: 2,
      pipelineHours: 3,
    });
  });

  it("should judge what is due on those same settings", async () => {
    await scheduler().runDueChecks();

    expect(dueChecksSpy.mock.calls[0]?.[2]).toEqual({
      boardMinutes: 1,
      mailMinutes: 2,
      pipelineHours: 3,
    });
  });

  describe("pollOnce()", () => {
    it("should poll from the start the first time", async () => {
      await scheduler().pollOnce();

      expect(telegram.getUpdatesSpy).toHaveBeenCalledWith(0);
    });

    it("should dispatch every update it was handed", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5), update(6)] });

      await scheduler().pollOnce();

      expect(dispatcher.handle).toHaveBeenCalledTimes(2);
    });

    it("should poll from past the last update it saw", async () => {
      const poller = scheduler();
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5)] });
      await poller.pollOnce();

      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [] });
      await poller.pollOnce();

      expect(telegram.getUpdatesSpy).toHaveBeenLastCalledWith(6);
    });

    it("should keep its own place, not one shared with another listener", async () => {
      const first = scheduler();
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5)] });
      await first.pollOnce();

      await scheduler().pollOnce();

      expect(telegram.getUpdatesSpy).toHaveBeenLastCalledWith(0);
    });

    it("should carry on with the batch when one update cannot be handled", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5), update(6)] });
      vi.mocked(dispatcher.handle).mockRejectedValueOnce(new Error("handler blew up"));

      await scheduler().pollOnce();

      expect(dispatcher.handle).toHaveBeenCalledTimes(2);
    });

    it("should log the update it could not handle", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5)] });
      vi.mocked(dispatcher.handle).mockRejectedValue(new Error("handler blew up"));

      await scheduler().pollOnce();

      expect(logger.errorSpy).toHaveBeenCalledWith("update 5 failed — handler blew up");
    });

    it("should not read a failed handler as Telegram being unreachable", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5)] });
      vi.mocked(dispatcher.handle).mockRejectedValue(new Error("handler blew up"));

      await scheduler().pollOnce();

      expect(alerts.noteSuccess).toHaveBeenCalledWith("telegram");
    });

    it("should confirm an update only once it has been handled", async () => {
      const poller = scheduler();
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [update(5)] });
      vi.mocked(dispatcher.handle).mockImplementation(async () => {
        telegram.getUpdatesSpy.mockResolvedValue({ ok: true, result: [] });

        expect(telegram.getUpdatesSpy).toHaveBeenLastCalledWith(0);
      });

      await poller.pollOnce();
      await poller.pollOnce();

      expect(telegram.getUpdatesSpy).toHaveBeenLastCalledWith(6);
    });

    it("should survive a poll that answered without a result", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true });

      await expect(scheduler().pollOnce()).resolves.toBeUndefined();
    });

    it("should dispatch nothing when the poll answered without a result", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: true });

      await scheduler().pollOnce();

      expect(dispatcher.handle).not.toHaveBeenCalled();
    });

    it("should record that Telegram is reachable", async () => {
      await scheduler().pollOnce();

      expect(alerts.noteSuccess).toHaveBeenCalledWith("telegram");
    });

    it("should treat a refusal as a failure, not as an empty poll", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: false, error_code: 401, description: "Unauthorized" });

      await scheduler().pollOnce();

      expect(alerts.noteSuccess).not.toHaveBeenCalled();
    });

    it("should name the code and the reason Telegram refused with", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: false, error_code: 401, description: "Unauthorized" });

      await scheduler().pollOnce();

      expect(logger.errorSpy).toHaveBeenCalledWith(
        "poll error — getUpdates refused with 401: Unauthorized"
      );
    });

    it("should back off after a refusal, which otherwise spins against the API", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: false, error_code: 409, description: "Conflict" });

      await scheduler().pollOnce();

      expect(sleeping.waits()).toEqual([POLL_RETRY_MS]);
    });

    it("should report a refusal so a revoked token reaches the user", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({ ok: false, error_code: 401, description: "Unauthorized" });

      await scheduler().pollOnce();

      expect(alerts.noteFailure).toHaveBeenCalledWith("telegram", expect.any(Error));
    });

    it("should dispatch nothing out of a refused poll", async () => {
      telegram.getUpdatesSpy.mockResolvedValue({
        ok: false,
        error_code: 401,
        result: [update(5)],
      });

      await scheduler().pollOnce();

      expect(dispatcher.handle).not.toHaveBeenCalled();
    });

    it("should not throw when the poll fails", async () => {
      telegram.getUpdatesSpy.mockRejectedValue(new Error("fetch failed"));

      await expect(scheduler().pollOnce()).resolves.toBeUndefined();
    });

    it("should log a failed poll", async () => {
      telegram.getUpdatesSpy.mockRejectedValue(new Error("fetch failed"));

      await scheduler().pollOnce();

      expect(logger.errorSpy).toHaveBeenCalledWith("poll error — fetch failed");
    });

    it("should record a failed poll, so the alert goes out once we are back", async () => {
      const error = new Error("fetch failed");
      telegram.getUpdatesSpy.mockRejectedValue(error);

      await scheduler().pollOnce();

      expect(alerts.noteFailure).toHaveBeenCalledWith("telegram", error);
    });

    it("should back off after a failed poll rather than spin", async () => {
      telegram.getUpdatesSpy.mockRejectedValue(new Error("fetch failed"));

      await scheduler().pollOnce();

      expect(sleeping.waits()).toEqual([POLL_RETRY_MS]);
    });

    it("should not back off after a poll that worked", async () => {
      await scheduler().pollOnce();

      expect(sleeping.sleepSpy).not.toHaveBeenCalled();
    });

    it("should not record success for a poll that failed", async () => {
      telegram.getUpdatesSpy.mockRejectedValue(new Error("fetch failed"));

      await scheduler().pollOnce();

      expect(alerts.noteSuccess).not.toHaveBeenCalled();
    });
  });

  describe("runDueChecks()", () => {
    it("should ask what is due against the current moment", async () => {
      await scheduler(() => NOW).runDueChecks();

      expect(dueChecksSpy.mock.calls[0]?.[1]).toBe(NOW);
    });

    it("should run nothing but the daily report when nothing is due", async () => {
      await scheduler().runDueChecks();

      expect([
        watchReadyToApproveSpy.mock.calls.length,
        checkMailSpy.mock.calls.length,
        vi.mocked(pipeline.start).mock.calls.length,
      ]).toEqual([0, 0, 0]);
    });

    it("should always ask whether the daily report is due", async () => {
      await scheduler().runDueChecks();

      expect(sendDailyReportIfDueSpy).toHaveBeenCalledTimes(1);
    });

    it("should watch the board when the board check is due", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });

      await scheduler().runDueChecks();

      expect(watchReadyToApproveSpy).toHaveBeenCalledTimes(1);
    });

    it("should check the mail when the mail check is due", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, mail: true });

      await scheduler().runDueChecks();

      expect(checkMailSpy).toHaveBeenCalledTimes(1);
    });

    it("should start a search when the search is due", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, pipeline: true });

      await scheduler().runDueChecks();

      expect(pipeline.start).toHaveBeenCalledTimes(1);
    });

    it("should stamp a check it ran, so it is not due again at once", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });
      const runner = scheduler(() => NOW);

      await runner.runDueChecks();
      await runner.runDueChecks();

      expect(dueChecksSpy.mock.calls[1]?.[0]).toMatchObject({ board: NOW });
    });

    it("should stamp the mail check it ran", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, mail: true });
      const runner = scheduler(() => NOW);

      await runner.runDueChecks();
      await runner.runDueChecks();

      expect(dueChecksSpy.mock.calls[1]?.[0]).toMatchObject({ mail: NOW });
    });

    it("should stamp the search it started", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, pipeline: true });
      const runner = scheduler(() => NOW);

      await runner.runDueChecks();
      await runner.runDueChecks();

      expect(dueChecksSpy.mock.calls[1]?.[0]).toMatchObject({ pipeline: NOW });
    });

    it("should record a mail check that worked under its own name", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, mail: true });

      await scheduler().runDueChecks();

      expect(alerts.noteSuccess).toHaveBeenCalledWith("mail check");
    });

    it("should leave a check it did not run un-stamped", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });
      startingScheduleSpy.mockReturnValue({ board: 0, mail: 0, pipeline: 0 });
      const runner = scheduler(() => NOW);

      await runner.runDueChecks();
      await runner.runDueChecks();

      expect(dueChecksSpy.mock.calls[1]?.[0]).toMatchObject({ mail: 0 });
    });

    it("should record a check that worked", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });

      await scheduler().runDueChecks();

      expect(alerts.noteSuccess).toHaveBeenCalledWith("board check");
    });

    it("should record a check that failed", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });
      const error = new Error("trello is down");
      watchReadyToApproveSpy.mockRejectedValue(error);

      await scheduler().runDueChecks();

      expect(alerts.noteFailure).toHaveBeenCalledWith("board check", error);
    });

    it("should log a check that failed", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });
      watchReadyToApproveSpy.mockRejectedValue(new Error("trello is down"));

      await scheduler().runDueChecks();

      expect(logger.errorSpy).toHaveBeenCalledWith("board check failed — trello is down");
    });

    it("should carry on to the next check after one fails", async () => {
      dueChecksSpy.mockReturnValue({ board: true, mail: true, pipeline: false });
      watchReadyToApproveSpy.mockRejectedValue(new Error("trello is down"));

      await scheduler().runDueChecks();

      expect(checkMailSpy).toHaveBeenCalledTimes(1);
    });

    it("should still send the daily report after a check fails", async () => {
      dueChecksSpy.mockReturnValue({ ...nothingDue, board: true });
      watchReadyToApproveSpy.mockRejectedValue(new Error("trello is down"));

      await scheduler().runDueChecks();

      expect(sendDailyReportIfDueSpy).toHaveBeenCalledTimes(1);
    });

    it("should name the daily report when it fails", async () => {
      sendDailyReportIfDueSpy.mockRejectedValue(new Error("telegram is down"));

      await scheduler().runDueChecks();

      expect(logger.errorSpy).toHaveBeenCalledWith("daily report failed — telegram is down");
    });

    it("should read the clock itself when it was not given one", async () => {
      const runner = createScheduler({ alerts, dispatcher, pipeline });
      await runner.runDueChecks();

      expect(typeof dueChecksSpy.mock.calls[0]?.[1]).toBe("number");
    });
  });
});
