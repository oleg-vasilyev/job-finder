import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const fetching = new FetchRetryStub();
const configuration = new ConfigInstanceStub();
const sleeping = new SleepStub();
const logger = new LoggerStub();
const toGreenhouseJobsSpy = vi.fn<(payload: unknown, slug: string) => unknown[]>();
const toLeverJobsSpy = vi.fn<(payload: unknown, slug: string) => unknown[]>();
const toAshbyJobsSpy = vi.fn<(payload: unknown, slug: string) => unknown[]>();

vi.mock("#shared/http/fetch-retry.ts", () => fetching.module);
vi.mock("#shared/config/config-instance.ts", () => configuration.module);
vi.mock("#shared/timing/sleep.ts", () => sleeping.module);
vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#sources/domain/ats-jobs.ts", () => ({
  toGreenhouseJobs: (payload: unknown, slug: string) => toGreenhouseJobsSpy(payload, slug),
  toLeverJobs: (payload: unknown, slug: string) => toLeverJobsSpy(payload, slug),
  toAshbyJobs: (payload: unknown, slug: string) => toAshbyJobsSpy(payload, slug),
}));

const { collectAts } = await import("#sources/io/ats-source.ts");


describe("collectAts()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetching.fetchJsonSpy.mockResolvedValue({ jobs: [] });
    sleeping.sleepSpy.mockResolvedValue(undefined);
    toGreenhouseJobsSpy.mockReturnValue([]);
    toLeverJobsSpy.mockReturnValue([]);
    toAshbyJobsSpy.mockReturnValue([]);
    configuration.config.atsWatchlist = { greenhouse: [], lever: [], ashby: [] };
  });

  it("should ask Greenhouse for a board's jobs with their content", async () => {
    configuration.config.atsWatchlist.greenhouse = ["acme"];

    await collectAts();

    expect(fetching.urlsFetched()).toEqual([
      "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true",
    ]);
  });

  it("should ask Lever for a board's postings as JSON", async () => {
    configuration.config.atsWatchlist.lever = ["globex"];

    await collectAts();

    expect(fetching.urlsFetched()).toEqual([
      "https://api.lever.co/v0/postings/globex?mode=json",
    ]);
  });

  it("should ask Ashby for a board through its posting API", async () => {
    configuration.config.atsWatchlist.ashby = ["linear"];

    await collectAts();

    expect(fetching.urlsFetched()).toEqual([
      "https://api.ashbyhq.com/posting-api/job-board/linear",
    ]);
  });

  it("should read every board of every kind on the watchlist", async () => {
    configuration.config.atsWatchlist = {
      greenhouse: ["acme", "initech"],
      lever: ["globex"],
      ashby: ["linear"],
    };

    await collectAts();

    expect(fetching.urlsFetched()).toHaveLength(4);
  });

  it("should tell the parser which company the postings came from", async () => {
    configuration.config.atsWatchlist.greenhouse = ["acme"];
    const payload = { jobs: [{ id: 1 }] };
    fetching.fetchJsonSpy.mockResolvedValue(payload);

    await collectAts();

    expect(toGreenhouseJobsSpy).toHaveBeenCalledWith(payload, "acme");
  });

  it("should gather the postings of every board into one list", async () => {
    configuration.config.atsWatchlist = { greenhouse: ["acme"], lever: ["globex"], ashby: [] };
    toGreenhouseJobsSpy.mockReturnValue([{ title: "One" }]);
    toLeverJobsSpy.mockReturnValue([{ title: "Two" }]);

    expect(await collectAts()).toEqual([{ title: "One" }, { title: "Two" }]);
  });

  it("should carry on to the next board when one of them fails", async () => {
    configuration.config.atsWatchlist.greenhouse = ["acme", "initech"];
    fetching.fetchJsonSpy
      .mockRejectedValueOnce(new Error("404 Not Found"))
      .mockResolvedValue({ jobs: [] });
    toGreenhouseJobsSpy.mockReturnValue([{ title: "Web Engineer" }]);

    expect(await collectAts()).toEqual([{ title: "Web Engineer" }]);
  });

  it("should name the board that failed, so a dead slug can be found", async () => {
    configuration.config.atsWatchlist.lever = ["gone"];
    fetching.fetchJsonSpy.mockRejectedValue(new Error("404 Not Found"));

    await collectAts();

    expect(logger.warnSpy).toHaveBeenCalledWith("lever:gone failed: 404 Not Found");
  });

  it("should cut a long failure down rather than log a page of it", async () => {
    const ERROR_TRUNC = 120;
    configuration.config.atsWatchlist.lever = ["gone"];
    fetching.fetchJsonSpy.mockRejectedValue(new Error("x".repeat(500)));

    await collectAts();

    expect(logger.warnSpy).toHaveBeenCalledWith(`lever:gone failed: ${"x".repeat(ERROR_TRUNC)}`);
  });

  it("should pause between boards to stay polite to each API", async () => {
    const BOARD_THROTTLE_MS = 500;
    configuration.config.atsWatchlist.greenhouse = ["acme", "initech"];

    await collectAts();

    expect(sleeping.waits()).toEqual([BOARD_THROTTLE_MS, BOARD_THROTTLE_MS]);
  });

  it("should pause after a failure too, since the API is the reason it failed", async () => {
    configuration.config.atsWatchlist.greenhouse = ["acme"];
    fetching.fetchJsonSpy.mockRejectedValue(new Error("404 Not Found"));

    await collectAts();

    expect(sleeping.waits()).toHaveLength(1);
  });

  it("should fetch nothing when the watchlist is empty", async () => {
    expect(await collectAts()).toEqual([]);
    expect(fetching.urlsFetched()).toEqual([]);
    expect(sleeping.waits()).toEqual([]);
  });
});
