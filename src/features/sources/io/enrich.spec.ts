import { beforeEach, describe, expect, it, vi } from "vitest";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const repository = new RepositoryStub();
const fetching = new FetchRetryStub();
const sleeping = new SleepStub();
const logger = new LoggerStub();
const extractDescriptionSpy = vi.fn<(html: string) => string | null>();

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);
vi.mock("#shared/http/fetch-retry.ts", () => fetching.module);
vi.mock("#shared/timing/sleep.ts", () => sleeping.module);
vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#sources/domain/linkedin-description.ts", () => ({
  extractDescription: (html: string) => extractDescriptionSpy(html),
}));

const { enrichNew } = await import("#sources/io/enrich.ts");

const waiting = (id: number, url: string) => ({ id, url });


describe("enrichNew()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetching.fetchTextSpy.mockResolvedValue("a posting");
    sleeping.sleepSpy.mockResolvedValue(undefined);
    extractDescriptionSpy.mockReturnValue("Build the app");
    repository.jobs.needingDescription.mockReturnValue([
      waiting(1, "https://linkedin.com/jobs/view/1"),
    ]);
  });

  it("should fetch the page of every job that still wants a description", async () => {
    repository.jobs.needingDescription.mockReturnValue([
      waiting(1, "https://linkedin.com/jobs/view/1"),
      waiting(2, "https://linkedin.com/jobs/view/2"),
    ]);

    await enrichNew();

    expect(fetching.urlsFetched()).toEqual([
      "https://linkedin.com/jobs/view/1",
      "https://linkedin.com/jobs/view/2",
    ]);
  });

  it("should store the description against the job it was read for", async () => {
    await enrichNew();

    expect(repository.jobs.saveDescription).toHaveBeenCalledWith(1, "Build the app");
  });

  it("should count the jobs it enriched", async () => {
    repository.jobs.needingDescription.mockReturnValue([
      waiting(1, "https://linkedin.com/jobs/view/1"),
      waiting(2, "https://linkedin.com/jobs/view/2"),
    ]);

    expect(await enrichNew()).toBe(2);
  });

  it("should ask for as many jobs as the caller allowed", async () => {
    const LIMIT = 5;

    await enrichNew(LIMIT);

    expect(repository.jobs.needingDescription).toHaveBeenCalledWith(LIMIT);
  });

  it("should ask for a default batch when the caller names no limit", async () => {
    const DEFAULT_LIMIT = 40;

    await enrichNew();

    expect(repository.jobs.needingDescription).toHaveBeenCalledWith(DEFAULT_LIMIT);
  });

  it("should store nothing for a page with no posting body on it", async () => {
    extractDescriptionSpy.mockReturnValue(null);

    await enrichNew();

    expect(repository.jobs.saveDescription).not.toHaveBeenCalled();
  });

  it("should not count a job whose page carried no description", async () => {
    extractDescriptionSpy.mockReturnValue(null);

    expect(await enrichNew()).toBe(0);
  });

  it("should carry on to the next job when one page fails to load", async () => {
    repository.jobs.needingDescription.mockReturnValue([
      waiting(1, "https://linkedin.com/jobs/view/1"),
      waiting(2, "https://linkedin.com/jobs/view/2"),
    ]);
    fetching.fetchTextSpy
      .mockRejectedValueOnce(new Error("429 Too Many Requests"))
      .mockResolvedValue("a posting");

    expect(await enrichNew()).toBe(1);
  });

  it("should name the job it could not read, so a run can be diagnosed", async () => {
    fetching.fetchTextSpy.mockRejectedValue(new Error("429 Too Many Requests"));

    await enrichNew();

    expect(logger.warnSpy).toHaveBeenCalledWith("#1 failed: 429 Too Many Requests");
  });

  it("should pause between pages rather than hammer the site", async () => {
    repository.jobs.needingDescription.mockReturnValue([
      waiting(1, "https://linkedin.com/jobs/view/1"),
      waiting(2, "https://linkedin.com/jobs/view/2"),
    ]);

    await enrichNew();

    expect(sleeping.waits()).toHaveLength(2);
  });

  it("should wait the base delay when the jitter rolls lowest", async () => {
    const THROTTLE_MIN_MS = 3000;
    vi.spyOn(Math, "random").mockReturnValue(0);

    await enrichNew();

    expect(sleeping.waits()).toEqual([THROTTLE_MIN_MS]);
  });

  it("should add the whole jitter when it rolls highest", async () => {
    const THROTTLE_MAX_MS = 5500;
    const ALMOST_ONE = 0.999999;
    vi.spyOn(Math, "random").mockReturnValue(ALMOST_ONE);

    await enrichNew();

    const [waited = 0] = sleeping.waits();
    expect(Math.round(waited)).toBe(THROTTLE_MAX_MS);
  });

  it("should say how many of the batch it managed to enrich", async () => {
    repository.jobs.needingDescription.mockReturnValue([
      waiting(1, "https://linkedin.com/jobs/view/1"),
      waiting(2, "https://linkedin.com/jobs/view/2"),
    ]);
    extractDescriptionSpy.mockReturnValueOnce("Build the app").mockReturnValueOnce(null);

    await enrichNew();

    expect(logger.infoSpy).toHaveBeenCalledWith("1/2 descriptions fetched");
  });

  it("should log under its own scope, so a run can be read apart from the rest", async () => {
    vi.resetModules();

    await import("#sources/io/enrich.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("enrich");
  });

  it("should also pause after a failure, since the site is the reason it failed", async () => {
    fetching.fetchTextSpy.mockRejectedValue(new Error("429 Too Many Requests"));

    await enrichNew();

    expect(sleeping.waits()).toHaveLength(1);
  });

  it("should do nothing at all when no job wants a description", async () => {
    repository.jobs.needingDescription.mockReturnValue([]);

    expect(await enrichNew()).toBe(0);
    expect(fetching.urlsFetched()).toEqual([]);
    expect(sleeping.waits()).toEqual([]);
  });
});
