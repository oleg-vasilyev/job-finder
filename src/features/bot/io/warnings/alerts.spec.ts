import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";


const logger = new LoggerStub();
const telegram = new TelegramClientStub();

const isTransientSpy = vi.fn();
const isRepeatSpy = vi.fn();
const isOutageSpy = vi.fn();
const outageMinutesSpy = vi.fn();

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#bot/domain/alert-policy.ts", () => ({
  isTransient: (error: Error) => isTransientSpy(error),
  isRepeat: (lastSentAt: number | undefined, now: number) => isRepeatSpy(lastSentAt, now),
  isOutage: (since: number, now: number) => isOutageSpy(since, now),
  outageMinutes: (since: number, now: number) => outageMinutesSpy(since, now),
}));

const { createAlerts } = await import("#bot/io/warnings/alerts.ts");

const NOW = 1_000_000;

describe("createAlerts()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    telegram.sendTelegramSpy.mockResolvedValue(undefined);
    isTransientSpy.mockReturnValue(false);
    isRepeatSpy.mockReturnValue(false);
    isOutageSpy.mockReturnValue(false);
    outageMinutesSpy.mockReturnValue(45);
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#bot/io/warnings/alerts.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("alert");
  });

  describe("alert()", () => {
    it("should send the text it was given", async () => {
      await createAlerts().alert("fatal", "the bot crashed", NOW);

      expect(telegram.textSent()).toBe("the bot crashed");
    });

    it("should ask whether this key has been alerted recently", async () => {
      await createAlerts().alert("fatal", "the bot crashed", NOW);

      expect(isRepeatSpy).toHaveBeenCalledWith(undefined, NOW);
    });

    it("should not send a repeat", async () => {
      isRepeatSpy.mockReturnValue(true);

      await createAlerts().alert("fatal", "the bot crashed", NOW);

      expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
    });

    it("should remember when it last alerted about a key", async () => {
      const alerts = createAlerts();
      await alerts.alert("fatal", "once", NOW);
      await alerts.alert("fatal", "twice", NOW + 1000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(NOW, NOW + 1000);
    });

    it("should keep each key's history apart", async () => {
      const alerts = createAlerts();
      await alerts.alert("fatal", "once", NOW);
      await alerts.alert("pipeline-run", "other", NOW + 1000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(undefined, NOW + 1000);
    });

    it("should not count an undelivered alert as sent, or the window closes on nothing", async () => {
      telegram.sendTelegramSpy.mockRejectedValue(new Error("telegram is down"));
      const alerts = createAlerts();
      await alerts.alert("fatal", "once", NOW);
      telegram.sendTelegramSpy.mockResolvedValue(undefined);
      await alerts.alert("fatal", "twice", NOW + 1000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(undefined, NOW + 1000);
    });

    it("should send again after a delivery failure rather than wait out the window", async () => {
      telegram.sendTelegramSpy.mockRejectedValueOnce(new Error("telegram is down"));
      const alerts = createAlerts();
      await alerts.alert("fatal", "once", NOW);
      await alerts.alert("fatal", "twice", NOW + 1000);

      expect(telegram.sendTelegramSpy.mock.lastCall?.[0]).toBe("twice");
    });

    it("should note that it alerted", async () => {
      await createAlerts().alert("fatal", "the bot crashed", NOW);

      expect(logger.warnSpy).toHaveBeenCalledWith("alerted: fatal");
    });

    it("should not throw when the alert itself cannot be delivered", async () => {
      telegram.sendTelegramSpy.mockRejectedValue(new Error("telegram is down"));

      await expect(createAlerts().alert("fatal", "text", NOW)).resolves.toBeUndefined();
    });

    it("should log an alert it could not deliver", async () => {
      telegram.sendTelegramSpy.mockRejectedValue(new Error("telegram is down"));

      await createAlerts().alert("fatal", "text", NOW);

      expect(logger.errorSpy).toHaveBeenCalledWith(
        "could not deliver alert fatal — telegram is down"
      );
    });

    it("should read the clock itself when it is not told the time", async () => {
      await createAlerts().alert("fatal", "text");

      expect(typeof isRepeatSpy.mock.calls[0]?.[1]).toBe("number");
    });
  });

  describe("noteFailure()", () => {
    it("should alert at once about a failure the user must fix", async () => {
      await createAlerts().noteFailure("board check", new Error("no such list"), NOW);

      expect(telegram.textSent()).toContain("board check is failing:");
    });

    it("should say the failure needs a person", async () => {
      await createAlerts().noteFailure("board check", new Error("no such list"), NOW);

      expect(telegram.textSent()).toContain("the bot can't fix it by retrying");
    });

    it("should carry the reason into the alert", async () => {
      await createAlerts().noteFailure("board check", new Error("no such list"), NOW);

      expect(telegram.textSent()).toContain("no such list");
    });

    it("should ask whether the failure is a network one", async () => {
      const error = new Error("fetch failed");

      await createAlerts().noteFailure("board check", error, NOW);

      expect(isTransientSpy).toHaveBeenCalledWith(error);
    });

    it("should not alert about a fresh network blip", async () => {
      isTransientSpy.mockReturnValue(true);

      await createAlerts().noteFailure("mail check", new Error("fetch failed"), NOW);

      expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
    });

    it("should time a network failure from when it started, not from now", async () => {
      isTransientSpy.mockReturnValue(true);
      const alerts = createAlerts();

      await alerts.noteFailure("mail check", new Error("fetch failed"), NOW);
      await alerts.noteFailure("mail check", new Error("fetch failed"), NOW + 60000);

      expect(isOutageSpy).toHaveBeenLastCalledWith(NOW, NOW + 60000);
    });

    it("should alert once a network failure has lasted", async () => {
      isTransientSpy.mockReturnValue(true);
      isOutageSpy.mockReturnValue(true);

      await createAlerts().noteFailure("mail check", new Error("fetch failed"), NOW);

      expect(telegram.textSent()).toContain("mail check has been failing for 45 min:");
    });

    it("should say an outage may fix itself", async () => {
      isTransientSpy.mockReturnValue(true);
      isOutageSpy.mockReturnValue(true);

      await createAlerts().noteFailure("mail check", new Error("fetch failed"), NOW);

      expect(telegram.textSent()).toContain("Nothing to do if it comes back on its own");
    });

    it("should read the clock itself when it is not told the time", async () => {
      await createAlerts().noteFailure("board check", new Error("no such list"));

      expect(telegram.sendTelegramSpy).toHaveBeenCalled();
    });

    it("should keep each check's alert history apart", async () => {
      const alerts = createAlerts();

      await alerts.noteFailure("board check", new Error("no such list"), NOW);
      await alerts.noteFailure("mail check", new Error("no such list"), NOW + 1000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(undefined, NOW + 1000);
    });

    it("should treat the same check failing twice as a repeat", async () => {
      const alerts = createAlerts();

      await alerts.noteFailure("board check", new Error("no such list"), NOW);
      await alerts.noteFailure("board check", new Error("no such list"), NOW + 1000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(NOW, NOW + 1000);
    });
  });

  describe("noteSuccess()", () => {
    it("should let the next failure of a recovered check alert again", async () => {
      isTransientSpy.mockReturnValue(true);
      isOutageSpy.mockReturnValue(true);
      const alerts = createAlerts();

      await alerts.noteFailure("mail check", new Error("fetch failed"), NOW);
      alerts.noteSuccess("mail check");
      await alerts.noteFailure("mail check", new Error("fetch failed"), NOW + 60000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(undefined, NOW + 60000);
    });

    it("should restart the outage clock for a recovered check", async () => {
      isTransientSpy.mockReturnValue(true);
      const alerts = createAlerts();

      await alerts.noteFailure("mail check", new Error("fetch failed"), NOW);
      alerts.noteSuccess("mail check");
      await alerts.noteFailure("mail check", new Error("fetch failed"), NOW + 60000);

      expect(isOutageSpy).toHaveBeenLastCalledWith(NOW + 60000, NOW + 60000);
    });

    it("should leave another check's history alone", async () => {
      const alerts = createAlerts();

      await alerts.alert("check:board check", "text", NOW);
      alerts.noteSuccess("mail check");
      await alerts.alert("check:board check", "text", NOW + 1000);

      expect(isRepeatSpy).toHaveBeenLastCalledWith(NOW, NOW + 1000);
    });
  });
});
