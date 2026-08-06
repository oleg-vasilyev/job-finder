import { beforeEach, describe, expect, it, vi } from "vitest";
import { BotFeatureStub } from "#bot/bot-feature.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const ONE_POLL = 1;
const TWO_POLLS = 2;

const bot = new BotFeatureStub();
const logger = new LoggerStub();

vi.mock("#bot/bot-feature.ts", () => bot.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

const runListener = async (): Promise<unknown> => {
  vi.resetModules();

  return import("#app/telegram-listener.ts").catch((failure: unknown) => failure);
};

describe("the listener", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    bot.stopAfter(ONE_POLL);
  });

  it("should log under its own scope", async () => {
    await runListener();

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("listener");
  });

  it("should start the bot", async () => {
    await runListener();

    expect(bot.startSpy).toHaveBeenCalledTimes(ONE_POLL);
  });

  it("should say it is up, which is the line the log is checked for", async () => {
    await runListener();

    expect(logger.infoSpy).toHaveBeenCalledWith("started");
  });

  it("should poll for updates", async () => {
    await runListener();

    expect(bot.pollOnceSpy).toHaveBeenCalled();
  });

  it("should run the due checks after each poll, not instead of them", async () => {
    bot.stopAfter(TWO_POLLS);

    await runListener();

    expect(bot.runDueChecksSpy).toHaveBeenCalledTimes(TWO_POLLS);
  });

  it("should keep polling rather than stop after the first pass", async () => {
    bot.stopAfter(TWO_POLLS);

    await runListener();

    expect(bot.pollOnceSpy.mock.calls.length).toBeGreaterThan(ONE_POLL);
  });

  it("should not start polling when registering the commands failed", async () => {
    bot.startSpy.mockRejectedValue(new Error("telegram refused the command list"));

    await runListener();

    expect(bot.pollOnceSpy).not.toHaveBeenCalled();
  });

  it("should let that failure end the process rather than run a bot with no menu", async () => {
    bot.startSpy.mockRejectedValue(new Error("telegram refused the command list"));

    expect(await runListener()).toBeInstanceOf(Error);
  });

  it("should not say it is up when the start failed", async () => {
    bot.startSpy.mockRejectedValue(new Error("telegram refused the command list"));

    await runListener();

    expect(logger.infoSpy).not.toHaveBeenCalledWith("started");
  });
});
