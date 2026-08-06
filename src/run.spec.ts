import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardStub } from "#board/board.stub.ts";
import { CollectStub } from "#sources/collect.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { DigestStub } from "#digest/digest.stub.ts";
import { EnrichStub } from "#sources/io/enrich.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { PackageStub } from "#application/package.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { RunExit } from "#shared/pipeline/run-exit.ts";
import { ScoreStub } from "#scoring/score.stub.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";


const repository = new RepositoryStub();
const configuration = new ConfigInstanceStub();
const logger = new LoggerStub();
const collecting = new CollectStub();
const enriching = new EnrichStub();
const scoring = new ScoreStub();
const boarding = new BoardStub();
const packaging = new PackageStub();
const digesting = new DigestStub();

const stages: string[] = [];

const SCORE = 82;

const boarded = (id: number): BoardedJob => ({
  id,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  score: SCORE,
  summary: "A frontend lead role.",
  list: "Review",
});

const cleanRun = () => ({
  collect: { fetched: 40, relevant: 12, added: 5, failedSources: 0, unstorable: 0 },
  score: { scored: 4, archived: 1, failedBatches: 0 },
  board: { boarded: [boarded(1), boarded(2)], failed: 0 },
  packages: { made: 2, failed: 0 },
});

let reported = cleanRun();

const ENRICHED = 3;

const recordsStage = <T>(spy: { mockImplementation: (run: () => Promise<T>) => unknown }, name: string, result: () => T) => {
  spy.mockImplementation(async () => {
    stages.push(name);

    return Promise.resolve(result());
  });
};

const collectAllSpy = collecting.collectAllSpy;
const enrichNewSpy = enriching.enrichNewSpy;
const scoreNewSpy = scoring.scoreNewSpy;
const syncBoardSpy = boarding.syncBoardSpy;
const makePackagesSpy = packaging.makePackagesSpy;
const sendRunDigestSpy = digesting.sendRunDigestSpy;

vi.mock("#sources/collect.ts", () => collecting.module);
vi.mock("#sources/registry.ts", () => ({ jobSources: [{ name: "remotive" }] }));
vi.mock("#sources/io/enrich.ts", () => enriching.module);
vi.mock("#scoring/score.ts", () => scoring.module);
vi.mock("#board/board.ts", () => boarding.module);
vi.mock("#application/package.ts", () => packaging.module);
vi.mock("#digest/digest.ts", () => digesting.module);
vi.mock("#shared/config/config-instance.ts", () => configuration.module);
vi.mock("#shared/repository/repository-instance.ts", () => repository.module);
vi.mock("#shared/logging/logger.ts", () => logger.module);

const runOnce = async (): Promise<void> => {
  stages.length = 0;
  vi.resetModules();

  await import("#app/run.ts");
};


describe("a radar pass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reported = cleanRun();

    recordsStage(collectAllSpy, "collect", () => reported.collect);
    recordsStage(enrichNewSpy, "enrich", () => ENRICHED);
    recordsStage(scoreNewSpy, "score", () => reported.score);
    recordsStage(syncBoardSpy, "board", () => reported.board);
    recordsStage(makePackagesSpy, "package", () => reported.packages);
    recordsStage(sendRunDigestSpy, "digest", () => undefined);
  });

  afterEach(() => {
    process.exitCode = undefined;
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
      failedSources: 0,
      unstorable: 0,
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
      boarded: [boarded(1), boarded(2)],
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

describe("how a pass ends", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reported = cleanRun();
  });

  afterEach(() => {
    process.exitCode = undefined;
  });

  it("should end clean when every stage did its work", async () => {
    await runOnce();

    expect(process.exitCode).toBeUndefined();
  });

  it("should end non-zero when a source could not be reached", async () => {
    reported.collect.failedSources = 1;

    await runOnce();

    expect(process.exitCode).toBe(RunExit.StageFailed);
  });

  it("should end non-zero when a scoring batch was lost", async () => {
    reported.score.failedBatches = 1;

    await runOnce();

    expect(process.exitCode).toBe(RunExit.StageFailed);
  });

  it("should end non-zero when a package could not be built", async () => {
    reported.packages.failed = 1;

    await runOnce();

    expect(process.exitCode).toBe(RunExit.StageFailed);
  });

  it("should end non-zero when a posting could not be stored", async () => {
    reported.collect.unstorable = 1;

    await runOnce();

    expect(process.exitCode).toBe(RunExit.StageFailed);
  });

  it("should end non-zero when a card could not be published", async () => {
    reported.board.failed = 1;

    await runOnce();

    expect(process.exitCode).toBe(RunExit.StageFailed);
  });

  it("should count the failures across every stage, not only the first that had one", async () => {
    reported.collect.failedSources = 2;
    reported.collect.unstorable = 4;
    reported.score.failedBatches = 1;
    reported.board.failed = 5;
    reported.packages.failed = 3;

    await runOnce();

    expect(logger.errorSpy).toHaveBeenCalledWith(
      "15 stage failure(s) this run — the errors above say which"
    );
  });

  it("should still send the digest for the part that worked", async () => {
    reported.score.failedBatches = 1;

    await runOnce();

    expect(sendRunDigestSpy).toHaveBeenCalled();
  });

  it("should say nothing about failures when there were none", async () => {
    await runOnce();

    expect(logger.errorSpy).not.toHaveBeenCalled();
  });
});
