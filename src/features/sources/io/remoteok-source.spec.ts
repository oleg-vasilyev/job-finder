import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";


const fetching = new FetchRetryStub();
const toRemoteOkJobsSpy = vi.fn<(payload: unknown) => unknown[]>();

vi.mock("#shared/http/fetch-retry.ts", () => fetching.module);

vi.mock("#sources/domain/remoteok-jobs.ts", () => ({
  toRemoteOkJobs: (payload: unknown) => toRemoteOkJobsSpy(payload),
}));

const { collectRemoteOk } = await import("#sources/io/remoteok-source.ts");


describe("collectRemoteOk()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetching.fetchJsonSpy.mockResolvedValue([]);
    toRemoteOkJobsSpy.mockReturnValue([]);
  });

  it("should read the whole feed, which the board publishes at one address", async () => {
    await collectRemoteOk();

    expect(fetching.urlsFetched()).toEqual(["https://remoteok.com/api"]);
  });

  it("should hand the payload to the parser rather than read it here", async () => {
    const payload = [{ legal: "notice" }, { position: "Web Engineer" }];
    fetching.fetchJsonSpy.mockResolvedValue(payload);

    await collectRemoteOk();

    expect(toRemoteOkJobsSpy).toHaveBeenCalledWith(payload);
  });

  it("should return the postings the parser made of it", async () => {
    const parsed = [{ title: "Web Engineer" }];
    toRemoteOkJobsSpy.mockReturnValue(parsed);

    expect(await collectRemoteOk()).toEqual(parsed);
  });
});
