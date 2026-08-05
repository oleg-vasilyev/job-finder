import { describe, expect, it, vi } from "vitest";


const collectRemotiveSpy = vi.fn();
const collectRemoteOkSpy = vi.fn();
const collectLinkedInGuestSpy = vi.fn();
const collectAtsSpy = vi.fn();

vi.mock("#sources/io/remotive-source.ts", () => ({ collectRemotive: collectRemotiveSpy }));
vi.mock("#sources/io/remoteok-source.ts", () => ({ collectRemoteOk: collectRemoteOkSpy }));
vi.mock("#sources/io/linkedin-guest-source.ts", () => ({
  collectLinkedInGuest: collectLinkedInGuestSpy,
}));
vi.mock("#sources/io/ats-source.ts", () => ({ collectAts: collectAtsSpy }));

const { jobSources } = await import("#sources/registry.ts");


describe("jobSources", () => {
  it("should list the four places the radar looks", () => {
    expect(jobSources.map((source) => source.name)).toEqual([
      "remotive",
      "remoteok",
      "linkedin-guest",
      "ats-watchlist",
    ]);
  });

  it("should point each name at its own collector", () => {
    expect(jobSources.map((source) => source.collect)).toEqual([
      collectRemotiveSpy,
      collectRemoteOkSpy,
      collectLinkedInGuestSpy,
      collectAtsSpy,
    ]);
  });

  it("should name every source, since the digest reports per source", () => {
    expect(jobSources.every((source) => source.name.length > 0)).toBe(true);
  });

  it("should give every source a distinct name, so two cannot merge in a report", () => {
    expect(new Set(jobSources.map((source) => source.name)).size).toBe(jobSources.length);
  });
});
