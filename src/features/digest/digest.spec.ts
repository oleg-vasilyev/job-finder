import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import type { RunSummary } from "#digest/render/run-digest.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";


const configuration = new ConfigInstanceStub();
const logger = new LoggerStub();
const telegram = new TelegramClientStub();
const trello = new TrelloClientStub();

const buildRunDigestSpy = vi.fn();

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#digest/render/run-digest.ts", () => ({
  buildRunDigest: (summary: unknown, threshold: number, boardUrl: string) =>
    buildRunDigestSpy(summary, threshold, boardUrl),
}));

const { sendRunDigest } = await import("#digest/digest.ts");

const boardedJob: BoardedJob = {
  id: 7,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  score: 82,
  summary: "A frontend lead role.",
  list: "Inbox",
};

const summary = (fields: Partial<RunSummary> = {}): RunSummary => ({
  newJobs: 14,
  scored: 3,
  archived: 11,
  packaged: 0,
  boarded: [boardedJob],
  ...fields,
});

describe("sendRunDigest()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configuration.config.thresholds.prepare = 75;
    buildRunDigestSpy.mockReturnValue("the digest");
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#digest/digest.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("digest");
  });

  it("should send nothing when the pass boarded nothing", async () => {
    await sendRunDigest(summary({ boarded: [] }));

    expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
  });

  it("should say why it sent nothing", async () => {
    await sendRunDigest(summary({ boarded: [] }));

    expect(logger.infoSpy).toHaveBeenCalledWith("nothing new for the board — no digest sent");
  });

  it("should not even render a digest it will not send", async () => {
    await sendRunDigest(summary({ boarded: [] }));

    expect(buildRunDigestSpy).not.toHaveBeenCalled();
  });

  it("should send the rendered digest", async () => {
    await sendRunDigest(summary());

    expect(telegram.textSent()).toBe("the digest");
  });

  it("should render against the configured preparation threshold", async () => {
    configuration.config.thresholds.prepare = 90;

    await sendRunDigest(summary());

    expect(buildRunDigestSpy.mock.calls[0]?.[1]).toBe(90);
  });

  it("should hand the renderer the board's own link", async () => {
    await sendRunDigest(summary());

    expect(buildRunDigestSpy.mock.calls[0]?.[2]).toBe("https://trello.com/b/board-789");
  });

  it("should hand the renderer the pass it was given", async () => {
    const pass = summary();

    await sendRunDigest(pass);

    expect(buildRunDigestSpy.mock.calls[0]?.[0]).toBe(pass);
  });

  it("should record that the digest went out", async () => {
    await sendRunDigest(summary());

    expect(logger.infoSpy).toHaveBeenCalledWith("digest sent to telegram");
  });

  it("should note the packages the pass prepared", async () => {
    await sendRunDigest(summary({ packaged: 2 }));

    expect(logger.infoSpy).toHaveBeenCalledWith("2 packages prepared");
  });

  it("should say nothing about packages when the pass prepared none", async () => {
    await sendRunDigest(summary());

    expect(logger.infoSpy.mock.calls.map(([line]) => line)).not.toContain("0 packages prepared");
  });

  it("should note the packages even on a pass that boarded nothing", async () => {
    await sendRunDigest(summary({ packaged: 2, boarded: [] }));

    expect(logger.infoSpy).toHaveBeenCalledWith("2 packages prepared");
  });
});
