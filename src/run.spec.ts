import { beforeEach, describe, expect, it, vi } from "vitest";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const repository = new RepositoryStub();
const configuration = new ConfigInstanceStub();
const logger = new LoggerStub();

const stages: string[] = [];

const stage = <T>(name: string, result: T) =>
  vi.fn(async () => {
    stages.push(name);

    return Promise.resolve(result);
  });

const collectAllSpy = stage("collect", { fetched: 40, relevant: 12, added: 5 });
const enrichNewSpy = stage("enrich", 3);
const scoreNewSpy = stage("score", { scored: 4, archived: 1 });
const syncBoardSpy = stage("board", [{ id: 1 }, { id: 2 }]);
const makePackagesSpy = stage("package", 2);
const sendRunDigestSpy = stage("digest", undefined);

vi.mock("#sources/collect.ts", () => ({ collectAll: collectAllSpy }));
vi.mock("#sources/registry.ts", () => ({ jobSources: [{ name: "remotive" }] }));
vi.mock("#sources/io/enrich.ts", () => ({ enrichNew: enrichNewSpy }));
vi.mock("#scoring/score.ts", () => ({ scoreNew: scoreNewSpy }));
vi.mock("#board/board.ts", () => ({ syncBoard: syncBoardSpy }));
vi.mock("#application/package.ts", () => ({ makePackages: makePackagesSpy }));
vi.mock("#digest/digest.ts", () => ({ sendRunDigest: sendRunDigestSpy }));
vi.mock("#shared/config/config-instance.ts", () => configuration.module);
vi.mock("#shared/repository/repository-instance.ts", () => repository.module);
vi.mock("#shared/logging/logger.ts", () => logger.module);

// The module *is* the pass: importing it runs one. Every case rebuilds it.
const runOnce = async (): Promise<void> => {
  stages.length = 0;
  vi.resetModules();

  await import("#app/run.ts");
};


describe("a radar pass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should run the stages in the order each one's input is written by", async () => {
    await runOnce();

    expect(stages).toEqual(["collect", "enrich", "score", "board", "package", "digest"]);
  });

  it("should hand the collector the source list and the title filter", async () => {
    const titleFilter = { include: [/frontend/], exclude: [/php/] };
    configuration.config.titleFilter = titleFilter;

    await runOnce();

    expect(collectAllSpy).toHaveBeenCalledWith([{ name: "remotive" }], titleFilter);
  });

  it("should record the pass with the counts the stages reported", async () => {
    await runOnce();

    expect(repository.runs.record).toHaveBeenCalledWith({
      fetched: 40,
      relevant: 12,
      added: 5,
      boarded: 2,
    });
  });

  it("should record the pass before the digest, which may fail to reach Telegram", async () => {
    const order: string[] = [];
    repository.runs.record.mockImplementation(() => {
      order.push("record");
    });
    sendRunDigestSpy.mockImplementation(async () => {
      order.push("digest");

      return Promise.resolve(undefined);
    });

    await runOnce();

    expect(order).toEqual(["record", "digest"]);
  });

  it("should tell the digest what the pass produced", async () => {
    await runOnce();

    expect(sendRunDigestSpy).toHaveBeenCalledWith({
      newJobs: 5,
      scored: 4,
      archived: 1,
      boarded: [{ id: 1 }, { id: 2 }],
      packaged: 2,
    });
  });

  it("should mark both ends of the pass in the log, a run being unattended", async () => {
    await runOnce();

    expect(logger.infoSpy).toHaveBeenCalledWith("run started");
    expect(logger.infoSpy).toHaveBeenCalledWith("run finished");
  });

  it("should log under the pipeline scope", async () => {
    await runOnce();

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("pipeline");
  });
});
