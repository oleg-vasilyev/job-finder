import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const fetching = new FetchRetryStub();
const configuration = new ConfigInstanceStub();
const sleeping = new SleepStub();
const logger = new LoggerStub();
const extractCardsSpy = vi.fn<(html: string) => unknown[]>();

vi.mock("#shared/http/fetch-retry.ts", () => fetching.module);
vi.mock("#shared/config/config-instance.ts", () => configuration.module);
vi.mock("#shared/timing/sleep.ts", () => sleeping.module);
vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#sources/domain/linkedin-cards.ts", () => ({
  extractCards: (html: string) => extractCardsSpy(html),
}));

const { collectLinkedInGuest } = await import("#sources/io/linkedin-guest-source.ts");

const A_FULL_PAGE = Array.from({ length: 25 }, (_, index) => ({ title: `Job ${String(index)}` }));

const search = (overrides: Partial<{ keywords: string; location: string; remoteOnly: boolean }>) => ({
  keywords: "frontend",
  location: "Tbilisi",
  remoteOnly: false,
  ...overrides,
});


describe("collectLinkedInGuest()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetching.fetchTextSpy.mockResolvedValue("<li>a card</li>");
    sleeping.sleepSpy.mockResolvedValue(undefined);
    extractCardsSpy.mockReturnValue([]);
    configuration.config.linkedinGuest.pagesPerSearch = 1;
    configuration.config.linkedinGuest.searches = [search({})];
  });

  it("should ask the guest endpoint for the configured search", async () => {
    await collectLinkedInGuest();

    const [url = ""] = fetching.urlsFetched();
    expect(url).toContain("keywords=frontend");
    expect(url).toContain("location=Tbilisi");
  });

  it("should start the first page at the beginning of the results", async () => {
    await collectLinkedInGuest();

    expect(fetching.urlsFetched()[0]).toContain("start=0");
  });

  it("should page by the number of cards the endpoint answers with", async () => {
    const SECOND_PAGE_START = 25;
    configuration.config.linkedinGuest.pagesPerSearch = 2;
    extractCardsSpy.mockReturnValue(A_FULL_PAGE);

    await collectLinkedInGuest();

    expect(fetching.urlsFetched()[1]).toContain(`start=${String(SECOND_PAGE_START)}`);
  });

  it("should ask for remote roles with the endpoint's filter code, not a keyword", async () => {
    configuration.config.linkedinGuest.searches = [search({ remoteOnly: true })];

    await collectLinkedInGuest();

    expect(fetching.urlsFetched()[0]).toContain("f_WT=2");
  });

  it("should leave the remote filter off when the search does not ask for it", async () => {
    await collectLinkedInGuest();

    expect(fetching.urlsFetched()[0]).not.toContain("f_WT");
  });

  it("should hand the page to the parser rather than read the markup here", async () => {
    fetching.fetchTextSpy.mockResolvedValue("<li>a card</li>");

    await collectLinkedInGuest();

    expect(extractCardsSpy).toHaveBeenCalledWith("<li>a card</li>");
  });

  it("should return the cards the parser found", async () => {
    const cards = [{ title: "Web Engineer" }];
    extractCardsSpy.mockReturnValue(cards);

    expect(await collectLinkedInGuest()).toEqual(cards);
  });

  it("should stop paging when a short page says the results have run out", async () => {
    configuration.config.linkedinGuest.pagesPerSearch = 3;
    extractCardsSpy.mockReturnValue([{ title: "the only one" }]);

    await collectLinkedInGuest();

    expect(fetching.urlsFetched()).toHaveLength(1);
  });

  it("should keep paging while every page comes back full", async () => {
    configuration.config.linkedinGuest.pagesPerSearch = 3;
    extractCardsSpy.mockReturnValue(A_FULL_PAGE);

    await collectLinkedInGuest();

    expect(fetching.urlsFetched()).toHaveLength(3);
  });

  it("should run every configured search", async () => {
    configuration.config.linkedinGuest.searches = [
      search({}),
      search({ keywords: "web engineer" }),
    ];

    await collectLinkedInGuest();

    expect(fetching.urlsFetched()).toHaveLength(2);
  });

  it("should give up on a search whose page failed rather than page past it", async () => {
    configuration.config.linkedinGuest.pagesPerSearch = 3;
    fetching.fetchTextSpy.mockRejectedValue(new Error("429 Too Many Requests"));

    await collectLinkedInGuest();

    expect(fetching.urlsFetched()).toHaveLength(1);
  });

  it("should carry on with the next search after one of them failed", async () => {
    configuration.config.linkedinGuest.searches = [
      search({}),
      search({ keywords: "web engineer" }),
    ];
    fetching.fetchTextSpy
      .mockRejectedValueOnce(new Error("429 Too Many Requests"))
      .mockResolvedValue("<li>a card</li>");
    extractCardsSpy.mockReturnValue([{ title: "Web Engineer" }]);

    expect(await collectLinkedInGuest()).toEqual([{ title: "Web Engineer" }]);
  });

  it("should name the search that failed, so a run can be diagnosed", async () => {
    fetching.fetchTextSpy.mockRejectedValue(new Error("429 Too Many Requests"));

    await collectLinkedInGuest();

    expect(logger.warnSpy).toHaveBeenCalledWith(
      '"frontend" @ "Tbilisi" p0 failed: 429 Too Many Requests'
    );
  });

  it("should pause between pages rather than hammer the endpoint", async () => {
    const THROTTLE_MIN_MS = 4000;
    vi.spyOn(Math, "random").mockReturnValue(0);
    extractCardsSpy.mockReturnValue(A_FULL_PAGE);

    await collectLinkedInGuest();

    expect(sleeping.waits()).toEqual([THROTTLE_MIN_MS]);
  });

  it("should add the whole jitter when it rolls highest", async () => {
    const THROTTLE_MAX_MS = 7000;
    const ALMOST_ONE = 0.999999;
    vi.spyOn(Math, "random").mockReturnValue(ALMOST_ONE);
    extractCardsSpy.mockReturnValue(A_FULL_PAGE);

    await collectLinkedInGuest();

    const [waited = 0] = sleeping.waits();
    expect(Math.round(waited)).toBe(THROTTLE_MAX_MS);
  });

  it("should not pause after the page that ended a search", async () => {
    await collectLinkedInGuest();

    expect(sleeping.waits()).toEqual([]);
  });

  it("should fetch nothing when no search is configured", async () => {
    configuration.config.linkedinGuest.searches = [];

    expect(await collectLinkedInGuest()).toEqual([]);
    expect(fetching.urlsFetched()).toEqual([]);
  });
});
