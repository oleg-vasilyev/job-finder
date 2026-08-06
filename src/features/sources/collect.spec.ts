import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import type { TitleFilter } from "#shared/title-filter/title-filter.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";
import type { JobCollector } from "#sources/registry.ts";


const logger = new LoggerStub();
const repository = new RepositoryStub();

const passesTitleFilterSpy = vi.fn();
const searchableTextSpy = vi.fn();

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/title-filter/title-filter.ts", () => ({
  passesTitleFilter: (text: string, filter: unknown) => passesTitleFilterSpy(text, filter),
  searchableText: (job: unknown) => searchableTextSpy(job),
}));

const { collectAll } = await import("#sources/collect.ts");

const FILTER: TitleFilter = { include: [], exclude: [] };

const rawJob = (title: string): RawJob => ({
  source: "remotive",
  title,
  company: "Acme",
  url: `https://example.com/${title}`,
});

const source = (name: string, jobs: RawJob[]): JobCollector => ({
  name,
  collect: () => Promise.resolve(jobs),
});

const failingSource = (name: string, message: string): JobCollector => ({
  name,
  collect: () => Promise.reject(new Error(message)),
});

describe("collectAll()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    passesTitleFilterSpy.mockReturnValue(true);
    searchableTextSpy.mockImplementation((job: RawJob) => job.title);
    repository.jobs.insert.mockReturnValue(true);
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#sources/collect.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("collect");
  });

  it("should report an empty funnel when there are no sources", async () => {
    expect(await collectAll([], FILTER)).toEqual({
      fetched: 0,
      relevant: 0,
      added: 0,
      failedSources: 0,
      unstorable: 0,
    });
  });

  it("should count everything the sources returned", async () => {
    const collected = await collectAll(
      [source("remotive", [rawJob("a"), rawJob("b")]), source("remoteok", [rawJob("c")])],
      FILTER
    );

    expect(collected.fetched).toBe(3);
  });

  it("should count what the title filter kept", async () => {
    passesTitleFilterSpy.mockReturnValueOnce(true).mockReturnValueOnce(false);

    const collected = await collectAll([source("remotive", [rawJob("a"), rawJob("b")])], FILTER);

    expect(collected.relevant).toBe(1);
  });

  it("should count only the jobs the database had not seen", async () => {
    repository.jobs.insert.mockReturnValueOnce(true).mockReturnValueOnce(false);

    const collected = await collectAll([source("remotive", [rawJob("a"), rawJob("b")])], FILTER);

    expect(collected.added).toBe(1);
  });

  it("should judge each job by its searchable text, not by the raw record", async () => {
    searchableTextSpy.mockReturnValue("senior frontend engineer acme");

    await collectAll([source("remotive", [rawJob("a")])], FILTER);

    expect(passesTitleFilterSpy).toHaveBeenCalledWith("senior frontend engineer acme", FILTER);
  });

  it("should filter against the filter it was given, not one of its own", async () => {
    const strict: TitleFilter = { include: [/lead/], exclude: [] };

    await collectAll([source("remotive", [rawJob("a")])], strict);

    expect(passesTitleFilterSpy.mock.calls[0]?.[1]).toBe(strict);
  });

  it("should not store a job the filter rejected", async () => {
    passesTitleFilterSpy.mockReturnValue(false);

    await collectAll([source("remotive", [rawJob("a")])], FILTER);

    expect(repository.jobs.insert).not.toHaveBeenCalled();
  });

  it("should store the job as the source returned it", async () => {
    const job = rawJob("a");

    await collectAll([source("remotive", [job])], FILTER);

    expect(repository.jobs.insert).toHaveBeenCalledWith(job);
  });

  it("should let one failing source cost only its own jobs", async () => {
    const collected = await collectAll(
      [failingSource("remotive", "429"), source("remoteok", [rawJob("c")])],
      FILTER
    );

    expect(collected).toEqual({
      fetched: 1,
      relevant: 1,
      added: 1,
      failedSources: 1,
      unstorable: 0,
    });
  });

  it("should let one unstorable posting cost only itself", async () => {
    repository.jobs.insert
      .mockImplementationOnce(() => {
        throw new TypeError("Invalid URL");
      })
      .mockReturnValue(true);

    const collected = await collectAll(
      [source("remotive", [rawJob("a"), rawJob("b")])],
      FILTER
    );

    expect(collected.added).toBe(1);
  });

  it("should count a posting it could not store, so the pass can end non-zero", async () => {
    repository.jobs.insert.mockImplementation(() => {
      throw new TypeError("Invalid URL");
    });

    const collected = await collectAll([source("remotive", [rawJob("a"), rawJob("b")])], FILTER);

    expect(collected.unstorable).toBe(2);
  });

  it("should name the posting it could not store and why", async () => {
    repository.jobs.insert.mockImplementation(() => {
      throw new TypeError("Invalid URL");
    });

    await collectAll([source("remotive", [rawJob("a")])], FILTER);

    expect(logger.errorSpy).toHaveBeenCalledWith(
      "remotive: could not store https://example.com/a — Invalid URL"
    );
  });

  it("should name the source that failed, and why", async () => {
    await collectAll([failingSource("remotive", "429 Too Many Requests")], FILTER);

    expect(logger.errorSpy).toHaveBeenCalledWith("remotive: failed — 429 Too Many Requests");
  });

  it("should count a failing source, so the pass can end non-zero instead of looking quiet", async () => {
    const collected = await collectAll(
      [failingSource("remotive", "429"), failingSource("remoteok", "500")],
      FILTER
    );

    expect(collected.failedSources).toBe(2);
  });

  it("should count no failures when every source answered", async () => {
    const collected = await collectAll([source("remotive", [rawJob("a")])], FILTER);

    expect(collected.failedSources).toBe(0);
  });

  it("should report the funnel per source, so a source that goes quiet is visible", async () => {
    passesTitleFilterSpy.mockReturnValueOnce(true).mockReturnValueOnce(false);

    await collectAll([source("remotive", [rawJob("a"), rawJob("b")])], FILTER);

    expect(logger.infoSpy).toHaveBeenCalledWith("remotive: fetched 2, relevant 1, new 1");
  });

  it("should keep the per-source lines in the order the sources were listed", async () => {
    await collectAll(
      [source("remotive", [rawJob("a")]), source("remoteok", [rawJob("b")])],
      FILTER
    );

    expect(logger.infoSpy.mock.calls.map(([line]) => line)).toEqual([
      "remotive: fetched 1, relevant 1, new 1",
      "remoteok: fetched 1, relevant 1, new 1",
      "total new jobs: 2",
    ]);
  });

  it("should close with the total that went into the database", async () => {
    await collectAll(
      [source("remotive", [rawJob("a")]), source("remoteok", [rawJob("b")])],
      FILTER
    );

    expect(logger.infoSpy).toHaveBeenCalledWith("total new jobs: 2");
  });

  it("should fetch the sources at the same time rather than one after another", async () => {
    const started: string[] = [];
    const slow = (name: string, delay: number): JobCollector => ({
      name,
      collect: () =>
        new Promise((resolve) => {
          started.push(name);
          setTimeout(() => resolve([]), delay);
        }),
    });

    await collectAll([slow("remotive", 20), slow("remoteok", 0)], FILTER);

    expect(started).toEqual(["remotive", "remoteok"]);
  });
});
