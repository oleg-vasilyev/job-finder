import { describe, expect, it } from "vitest";
import { toRemotiveJobs } from "#sources/domain/remotive-jobs.ts";


const posting = {
  id: 1937482,
  url: "https://remotive.com/remote-jobs/software-dev/senior-frontend-1937482",
  title: "Senior Frontend Engineer",
  company_name: "Acme",
  candidate_required_location: "Europe",
  salary: "$90,000 - $120,000",
  description: "<p>Build   <b>things</b> with Angular</p>",
  publication_date: "2026-08-01T09:00:00",
  tags: ["angular", "typescript"],
};

const payload = (...jobs: unknown[]) => ({ jobs });

const first = (...jobs: unknown[]) => toRemotiveJobs(payload(...jobs))[0];

describe("toRemotiveJobs()", () => {
  it("should read a whole posting", () => {
    expect(first(posting)).toEqual({
      source: "remotive",
      sourceId: "1937482",
      title: "Senior Frontend Engineer",
      company: "Acme",
      location: "Europe",
      url: "https://remotive.com/remote-jobs/software-dev/senior-frontend-1937482",
      description: "Build things with Angular",
      salary: "$90,000 - $120,000",
      tags: ["angular", "typescript"],
      postedAt: "2026-08-01T09:00:00",
    });
  });

  it("should tag every job with the source it came from", () => {
    expect(first(posting)?.source).toBe("remotive");
  });

  it("should read the id as text, since that is how it is stored", () => {
    expect(first({ ...posting, id: 42 })?.sourceId).toBe("42");
  });

  it("should strip the markup out of a description", () => {
    expect(first({ ...posting, description: "<div>Work<br>here</div>" })?.description).toBe(
      "Work here"
    );
  });

  it("should leave the description unset when the posting has none", () => {
    expect(first({ ...posting, description: undefined })?.description).toBeUndefined();
  });

  it("should call a posting with no stated location remote, which Remotive all are", () => {
    expect(first({ ...posting, candidate_required_location: "" })?.location).toBe("Remote");
  });

  it("should store no salary as an empty string rather than undefined", () => {
    expect(first({ ...posting, salary: undefined })?.salary).toBe("");
  });

  it("should keep every posting in the page", () => {
    expect(toRemotiveJobs(payload(posting, posting, posting))).toHaveLength(3);
  });

  it("should return nothing for a page with no jobs in it", () => {
    expect(toRemotiveJobs(payload())).toEqual([]);
  });

  it("should return nothing when the reply carries no jobs field at all", () => {
    expect(toRemotiveJobs({})).toEqual([]);
  });

  it("should return nothing when the reply is not an object", () => {
    expect(toRemotiveJobs("service unavailable")).toEqual([]);
  });

  it("should return nothing when the reply is null", () => {
    expect(toRemotiveJobs(null)).toEqual([]);
  });

  it("should return nothing when jobs is not a list", () => {
    expect(toRemotiveJobs({ jobs: "none" })).toEqual([]);
  });

  it("should drop a posting missing every field rather than pass an empty url on", () => {
    expect(toRemotiveJobs(payload({}))).toEqual([]);
  });

  it("should drop a posting with no url, which cannot be fingerprinted or opened", () => {
    expect(toRemotiveJobs(payload({ ...posting, url: undefined }))).toEqual([]);
  });

  it("should drop a posting with no title, since the filter has nothing to read", () => {
    expect(toRemotiveJobs(payload({ ...posting, title: undefined }))).toEqual([]);
  });

  it("should keep the postings around a dropped one", () => {
    expect(toRemotiveJobs(payload({}, posting))).toHaveLength(1);
  });

  it("should leave the source id unset rather than store the word undefined", () => {
    expect(first({ ...posting, id: undefined })?.sourceId).toBeUndefined();
  });

  it("should leave the source id unset when the feed sends null for it", () => {
    expect(first({ ...posting, id: null })?.sourceId).toBeUndefined();
  });

  it("should leave the source id unset when the feed sends an empty one", () => {
    expect(first({ ...posting, id: "" })?.sourceId).toBeUndefined();
  });
});
