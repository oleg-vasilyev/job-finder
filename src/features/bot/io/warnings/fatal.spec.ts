import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";


const CRASH_EXIT_CODE = 1;
const ALERT_GRACE_MS = 5000;

const logger = new LoggerStub();

vi.mock("#shared/logging/logger.ts", () => logger.module);

const { reportFatalErrors } = await import("#bot/io/warnings/fatal.ts");

const alerts = {
  alert: vi.fn(),
  noteSuccess: vi.fn(),
  noteFailure: vi.fn(),
} as unknown as Alerts;

const handlers = new Map<string, (reason: unknown) => void>();

const raise = async (event: string, reason: unknown): Promise<void> => {
  handlers.get(event)?.(reason);
  await vi.advanceTimersByTimeAsync(ALERT_GRACE_MS);
};

describe("reportFatalErrors()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    handlers.clear();

    vi.spyOn(process, "on").mockImplementation(((event: string, handler: (reason: unknown) => void) => {
      handlers.set(event, handler);

      return process;
    }) as typeof process.on);
    vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    vi.mocked(alerts.alert).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#bot/io/warnings/fatal.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("fatal");
  });

  it("should listen for an exception nobody caught", () => {
    reportFatalErrors(alerts);

    expect(handlers.has("uncaughtException")).toBe(true);
  });

  it("should listen for a rejection nobody awaited", () => {
    reportFatalErrors(alerts);

    expect(handlers.has("unhandledRejection")).toBe(true);
  });

  it("should log an uncaught exception with its stack", async () => {
    reportFatalErrors(alerts);
    const error = new Error("boom");
    error.stack = "Error: boom\n  at somewhere";

    await raise("uncaughtException", error);

    expect(logger.errorSpy).toHaveBeenCalledWith("uncaught exception: Error: boom\n  at somewhere");
  });

  it("should log a rejection under its own name", async () => {
    reportFatalErrors(alerts);

    await raise("unhandledRejection", new Error("boom"));

    expect(logger.errorSpy.mock.calls[0]?.[0]).toContain("unhandled rejection:");
  });

  it("should make an error out of a rejection that was not one", async () => {
    reportFatalErrors(alerts);

    await raise("unhandledRejection", "just a string");

    expect(logger.errorSpy.mock.calls[0]?.[0]).toContain("just a string");
  });

  it("should tell the user the bot is restarting", async () => {
    reportFatalErrors(alerts);

    await raise("uncaughtException", new Error("boom"));

    expect(alerts.alert).toHaveBeenCalledWith(
      "fatal",
      "The bot crashed and is restarting:\nboom\n\nIf this repeats, data/bot.log has the stack trace."
    );
  });

  it("should exit non-zero, so the supervisor starts it again", async () => {
    reportFatalErrors(alerts);

    await raise("uncaughtException", new Error("boom"));

    expect(process.exit).toHaveBeenCalledWith(CRASH_EXIT_CODE);
  });

  it("should quit anyway when the alert will not go out", async () => {
    vi.mocked(alerts.alert).mockReturnValue(new Promise(() => undefined));
    reportFatalErrors(alerts);

    await raise("uncaughtException", new Error("boom"));

    expect(process.exit).toHaveBeenCalledWith(CRASH_EXIT_CODE);
  });

  it("should log an error with no stack by its message", async () => {
    reportFatalErrors(alerts);
    const error = new Error("boom");
    error.stack = undefined;

    await raise("uncaughtException", error);

    expect(logger.errorSpy).toHaveBeenCalledWith("uncaught exception: boom");
  });
});
