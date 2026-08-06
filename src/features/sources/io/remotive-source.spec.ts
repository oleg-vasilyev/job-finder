import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const fetching = new FetchRetryStub();
const configuration = new ConfigInstanceStub();
const logger = new LoggerStub();
const toRemotiveJobsSpy = vi.fn<(payload: unknown) => unknown[]>();

vi.mock("#shared/http/fetch-retry.ts", () => fetching.module);
vi.mock("#shared/config/config-instance.ts", () => configuration.module);
vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#sources/domain/remotive-jobs.ts", () => ({
  toRemotiveJobs: (payload: unknown) => toRemotiveJobsSpy(payload),
}));

const { collectRemotive } = await import("#sources/io/remotive-source.ts");


describe("collectRemotive()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetching.fetchJsonSpy.mockResolvedValue({ jobs: [] });
    toRemotiveJobsSpy.mockReturnValue([]);
    configuration.config.remotive.searches = ["frontend"];
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#sources/io/remotive-source.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("remotive");
  });

  it("should ask the feed for the search the profile derived", async () => {
    await collectRemotive();

    expect(fetching.urlsFetched()[0]).toContain("search=frontend");
  });

  it("should escape a search that would otherwise break the query string", async () => {
    configuration.config.remotive.searches = ["react & vue"];

    await collectRemotive();

    expect(fetching.urlsFetched()[0]).toContain("search=react%20%26%20vue");
  });

  it("should ask for a full page rather than the feed's default", async () => {
    const RESULTS_PER_SEARCH = 100;

    await collectRemotive();

    expect(fetching.urlsFetched()[0]).toContain(`limit=${String(RESULTS_PER_SEARCH)}`);
  });

  it("should run every configured search", async () => {
    configuration.config.remotive.searches = ["frontend", "web engineer"];

    await collectRemotive();

    expect(fetching.urlsFetched()).toHaveLength(2);
  });

  it("should hand the payload to the parser rather than read it here", async () => {
    const payload = { jobs: [{ id: 1 }] };
    fetching.fetchJsonSpy.mockResolvedValue(payload);

    await collectRemotive();

    expect(toRemotiveJobsSpy).toHaveBeenCalledWith(payload);
  });

  it("should return the postings the parser made of it", async () => {
    const parsed = [{ title: "Web Engineer" }];
    toRemotiveJobsSpy.mockReturnValue(parsed);

    expect(await collectRemotive()).toEqual(parsed);
  });

  it("should gather the postings of every search into one list", async () => {
    configuration.config.remotive.searches = ["frontend", "web engineer"];
    toRemotiveJobsSpy
      .mockReturnValueOnce([{ title: "One" }])
      .mockReturnValueOnce([{ title: "Two" }]);

    expect(await collectRemotive()).toEqual([{ title: "One" }, { title: "Two" }]);
  });

  it("should keep the other searches when one of them fails", async () => {
    configuration.config.remotive.searches = ["frontend", "web engineer"];
    fetching.fetchJsonSpy.mockRejectedValueOnce(new Error("HTTP 503"));
    toRemotiveJobsSpy.mockReturnValue([{ title: "Two" }]);

    expect(await collectRemotive()).toEqual([{ title: "Two" }]);
  });

  it("should say in the log which search failed", async () => {
    fetching.fetchJsonSpy.mockRejectedValue(new Error("HTTP 503"));

    await collectRemotive();

    expect(logger.warnSpy).toHaveBeenCalledWith('remotive "frontend" failed: HTTP 503');
  });

  it("should not let a failed search throw out of the collector", async () => {
    fetching.fetchJsonSpy.mockRejectedValue(new Error("HTTP 503"));

    await expect(collectRemotive()).resolves.toEqual([]);
  });

  it("should fetch nothing when no search is configured", async () => {
    configuration.config.remotive.searches = [];

    expect(await collectRemotive()).toEqual([]);
    expect(fetching.urlsFetched()).toEqual([]);
  });
});
