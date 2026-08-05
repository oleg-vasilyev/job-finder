import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";


const fetching = new FetchRetryStub();
const configuration = new ConfigInstanceStub();
const toRemotiveJobsSpy = vi.fn<(payload: unknown) => unknown[]>();

vi.mock("#shared/http/fetch-retry.ts", () => fetching.module);
vi.mock("#shared/config/config-instance.ts", () => configuration.module);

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

  it("should fetch nothing when no search is configured", async () => {
    configuration.config.remotive.searches = [];

    expect(await collectRemotive()).toEqual([]);
    expect(fetching.urlsFetched()).toEqual([]);
  });
});
