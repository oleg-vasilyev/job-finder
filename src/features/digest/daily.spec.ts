import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";


const logger = new LoggerStub();
const repository = new RepositoryStub();
const telegram = new TelegramClientStub();
const trello = new TrelloClientStub();

const coverageStartSpy = vi.fn();
const localDaySpy = vi.fn();
const isReportDueSpy = vi.fn();
const buildDailyReportSpy = vi.fn();

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#digest/domain/coverage-window.ts", () => ({
  coverageStart: (now: Date) => coverageStartSpy(now),
}));

vi.mock("#digest/domain/local-day.ts", () => ({
  localDay: (now: Date) => localDaySpy(now),
}));

vi.mock("#digest/domain/report-due.ts", () => ({
  isReportDue: (now: Date, lastSentDay: string | undefined) => isReportDueSpy(now, lastSentDay),
}));

vi.mock("#digest/render/daily-report.ts", () => ({
  buildDailyReport: (totals: unknown, onBoard: number, boardUrl: string) =>
    buildDailyReportSpy(totals, onBoard, boardUrl),
}));

const { sendDailyReportIfDue } = await import("#digest/daily.ts");

const NOW = new Date(2026, 7, 5, 11, 0);

const totals = { passes: 96, fetched: 1200, relevant: 60, added: 14, boarded: 3 };

describe("sendDailyReportIfDue()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    isReportDueSpy.mockReturnValue(true);
    coverageStartSpy.mockReturnValue("2026-08-04 11:00:00");
    localDaySpy.mockReturnValue("2026-08-05");
    buildDailyReportSpy.mockReturnValue("the report");
    telegram.sendTelegramSpy.mockResolvedValue(undefined);
    repository.runs.totalsSince.mockReturnValue(totals);
    repository.jobs.countOnBoard.mockReturnValue(5);
    repository.botState.get.mockReturnValue(undefined);
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#digest/daily.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("daily");
  });

  it("should send nothing when the report is not due", async () => {
    isReportDueSpy.mockReturnValue(false);

    await sendDailyReportIfDue(NOW);

    expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
  });

  it("should not query the runs table when the report is not due", async () => {
    isReportDueSpy.mockReturnValue(false);

    await sendDailyReportIfDue(NOW);

    expect(repository.runs.totalsSince).not.toHaveBeenCalled();
  });

  it("should ask about the moment it was given and the day it last fired", async () => {
    repository.botState.get.mockReturnValue("2026-08-04");

    await sendDailyReportIfDue(NOW);

    expect(isReportDueSpy).toHaveBeenCalledWith(NOW, "2026-08-04");
  });

  it("should read the last-sent day out of the bot's own state", async () => {
    await sendDailyReportIfDue(NOW);

    expect(repository.botState.get).toHaveBeenCalledWith("daily_report_sent_on");
  });

  it("should sum the runs since the start of the window", async () => {
    await sendDailyReportIfDue(NOW);

    expect(repository.runs.totalsSince).toHaveBeenCalledWith("2026-08-04 11:00:00");
  });

  it("should work out the window from the moment it was given", async () => {
    await sendDailyReportIfDue(NOW);

    expect(coverageStartSpy).toHaveBeenCalledWith(NOW);
  });

  it("should render the report from the totals, the board count and the board link", async () => {
    await sendDailyReportIfDue(NOW);

    expect(buildDailyReportSpy).toHaveBeenCalledWith(
      totals,
      5,
      "https://trello.com/b/board-789"
    );
  });

  it("should send the rendered report", async () => {
    await sendDailyReportIfDue(NOW);

    expect(telegram.textSent()).toBe("the report");
  });

  it("should remember the day it fired, so it does not fire twice", async () => {
    await sendDailyReportIfDue(NOW);

    expect(repository.botState.set).toHaveBeenCalledWith("daily_report_sent_on", "2026-08-05");
  });

  it("should stamp the day of the moment it was given", async () => {
    await sendDailyReportIfDue(NOW);

    expect(localDaySpy).toHaveBeenCalledWith(NOW);
  });

  it("should not mark the day when Telegram refused the report", async () => {
    telegram.sendTelegramSpy.mockRejectedValue(new Error("telegram is down"));

    await expect(sendDailyReportIfDue(NOW)).rejects.toThrow("telegram is down");
    expect(repository.botState.set).not.toHaveBeenCalled();
  });

  it("should record that the report went out", async () => {
    await sendDailyReportIfDue(NOW);

    expect(logger.infoSpy).toHaveBeenCalledWith("daily report sent");
  });

  it("should read the clock itself when it is not told the time", async () => {
    await sendDailyReportIfDue();

    expect(isReportDueSpy.mock.calls[0]?.[0]).toBeInstanceOf(Date);
  });
});
