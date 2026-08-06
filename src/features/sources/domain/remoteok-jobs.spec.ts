import { describe, expect, it } from "vitest";
import { toRemoteOkJobs } from "#sources/domain/remoteok-jobs.ts";


const legalNotice = {
  legal: "By using this API you agree to the terms",
};

const posting = {
  id: "1099823",
  position: "Frontend Lead",
  company: "Globex",
  location: "Worldwide",
  tags: ["react", "remote"],
  url: "https://remoteok.com/remote-jobs/1099823",
  date: "2026-08-01T09:00:00+00:00",
  description: "<p>Lead   the <b>team</b></p>",
  salary_min: 90000,
  salary_max: 120000,
};

const first = (...jobs: unknown[]) => toRemoteOkJobs(jobs)[0];

describe("toRemoteOkJobs()", () => {
  it("should read a whole posting", () => {
    expect(first(posting)).toEqual({
      source: "remoteok",
      sourceId: "1099823",
      title: "Frontend Lead",
      company: "Globex",
      location: "Worldwide",
      url: "https://remoteok.com/remote-jobs/1099823",
      description: "Lead the team",
      salary: "$90000–$120000/year",
      tags: ["react", "remote"],
      postedAt: "2026-08-01T09:00:00+00:00",
    });
  });

  it("should drop the legal notice the feed opens with", () => {
    expect(toRemoteOkJobs([legalNotice, posting])).toHaveLength(1);
  });

  it("should drop a posting with no title, which cannot be scored", () => {
    expect(toRemoteOkJobs([{ ...posting, position: undefined }])).toEqual([]);
  });

  it("should drop a posting with no link, which cannot be applied to", () => {
    expect(toRemoteOkJobs([{ ...posting, url: undefined }])).toEqual([]);
  });

  it("should keep the postings that surround a dropped one", () => {
    expect(toRemoteOkJobs([posting, legalNotice, posting])).toHaveLength(2);
  });

  it("should build a salary range when both ends are known", () => {
    expect(first(posting)?.salary).toBe("$90000–$120000/year");
  });

  it("should state no salary when only the floor is known", () => {
    expect(first({ ...posting, salary_max: undefined })?.salary).toBe("");
  });

  it("should state no salary when only the ceiling is known", () => {
    expect(first({ ...posting, salary_min: undefined })?.salary).toBe("");
  });

  it("should state no salary when neither end is known", () => {
    expect(first({ ...posting, salary_min: undefined, salary_max: undefined })?.salary).toBe("");
  });

  it("should call a posting with no stated location remote", () => {
    expect(first({ ...posting, location: "" })?.location).toBe("Remote");
  });

  it("should leave the source id unset rather than store the string undefined", () => {
    expect(first({ ...posting, id: undefined })?.sourceId).toBeUndefined();
  });

  it("should leave the source id unset when the feed sends null for it", () => {
    expect(first({ ...posting, id: null })?.sourceId).toBeUndefined();
  });

  it("should leave the source id unset when the feed sends an empty one", () => {
    expect(first({ ...posting, id: "" })?.sourceId).toBeUndefined();
  });

  it("should store an unnamed company as empty rather than undefined", () => {
    expect(first({ ...posting, company: undefined })?.company).toBe("");
  });

  it("should strip the markup out of a description", () => {
    expect(first({ ...posting, description: "<ul><li>One</li></ul>" })?.description).toBe("One");
  });

  it("should return nothing when the feed is not a list", () => {
    expect(toRemoteOkJobs({ error: "rate limited" })).toEqual([]);
  });

  it("should return nothing for an empty feed", () => {
    expect(toRemoteOkJobs([])).toEqual([]);
  });
});
