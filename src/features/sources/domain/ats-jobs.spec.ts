import { describe, expect, it } from "vitest";
import { DESCRIPTION_CHARS } from "#shared/jobs/description-cap.ts";
import { toAshbyJobs, toGreenhouseJobs, toLeverJobs } from "#sources/domain/ats-jobs.ts";


const greenhousePosting = {
  id: 4512345,
  title: "Senior Frontend Engineer",
  location: { name: "Tbilisi, Georgia" },
  absolute_url: "https://boards.greenhouse.io/acme/jobs/4512345",
  content: "&lt;p&gt;Build   things&lt;/p&gt;",
  updated_at: "2026-08-01T09:00:00Z",
};

const leverPosting = {
  id: "abc-123",
  text: "Frontend Lead",
  categories: { location: "Berlin" },
  workplaceType: "hybrid",
  hostedUrl: "https://jobs.lever.co/globex/abc-123",
  descriptionPlain: "Lead the team",
  createdAt: 1785000000000,
};

const ashbyPosting = {
  id: "ash-1",
  title: "Web Engineer",
  location: "Lisbon",
  isRemote: true,
  jobUrl: "https://jobs.ashbyhq.com/linear/ash-1",
  descriptionPlain: "Build the app",
  publishedAt: "2026-08-01",
};

describe("toGreenhouseJobs()", () => {
  it("should read a whole posting", () => {
    expect(toGreenhouseJobs({ jobs: [greenhousePosting] }, "acme")[0]).toEqual({
      source: "ats:greenhouse:acme",
      sourceId: "4512345",
      title: "Senior Frontend Engineer",
      company: "acme",
      location: "Tbilisi, Georgia",
      url: "https://boards.greenhouse.io/acme/jobs/4512345",
      description: "Build things",
      postedAt: "2026-08-01T09:00:00Z",
    });
  });

  it("should name the board and the company in the source, so the origin is visible", () => {
    expect(toGreenhouseJobs({ jobs: [greenhousePosting] }, "vercel")[0]?.source).toBe(
      "ats:greenhouse:vercel"
    );
  });

  it("should use the slug as the company, since the board is the employer", () => {
    expect(toGreenhouseJobs({ jobs: [greenhousePosting] }, "vercel")[0]?.company).toBe("vercel");
  });

  it("should reach into the nested location object", () => {
    const posting = { ...greenhousePosting, location: { name: "Remote" } };

    expect(toGreenhouseJobs({ jobs: [posting] }, "acme")[0]?.location).toBe("Remote");
  });

  it("should survive a posting with no location object", () => {
    const posting = { ...greenhousePosting, location: undefined };

    expect(toGreenhouseJobs({ jobs: [posting] }, "acme")[0]?.location).toBe("");
  });

  it("should cap a description so one posting cannot bloat the database", () => {
    const posting = { ...greenhousePosting, content: "x".repeat(9000) };

    expect(toGreenhouseJobs({ jobs: [posting] }, "acme")[0]?.description).toHaveLength(
      DESCRIPTION_CHARS
    );
  });

  it("should leave the posted date unset when it is not a string", () => {
    const posting = { ...greenhousePosting, updated_at: 1785000000000 };

    expect(toGreenhouseJobs({ jobs: [posting] }, "acme")[0]?.postedAt).toBeUndefined();
  });

  it("should return nothing when the board answers with no jobs field", () => {
    expect(toGreenhouseJobs({}, "acme")).toEqual([]);
  });

  it("should return nothing when the board answers with an error", () => {
    expect(toGreenhouseJobs({ error: "not found" }, "acme")).toEqual([]);
  });
});

describe("toLeverJobs()", () => {
  it("should read a whole posting", () => {
    expect(toLeverJobs([leverPosting], "globex")[0]).toEqual({
      source: "ats:lever:globex",
      sourceId: "abc-123",
      title: "Frontend Lead",
      company: "globex",
      location: "Berlin, hybrid",
      url: "https://jobs.lever.co/globex/abc-123",
      description: "Lead the team",
      postedAt: new Date(1785000000000).toISOString(),
    });
  });

  it("should read the feed as a bare array, which is what Lever answers with", () => {
    expect(toLeverJobs([leverPosting, leverPosting], "globex")).toHaveLength(2);
  });

  it("should join the location and the workplace type, so hybrid is visible", () => {
    expect(toLeverJobs([leverPosting], "globex")[0]?.location).toBe("Berlin, hybrid");
  });

  it("should leave out the workplace type when the posting omits it", () => {
    const posting = { ...leverPosting, workplaceType: undefined };

    expect(toLeverJobs([posting], "globex")[0]?.location).toBe("Berlin");
  });

  it("should leave out the location when only the workplace type is known", () => {
    const posting = { ...leverPosting, categories: undefined };

    expect(toLeverJobs([posting], "globex")[0]?.location).toBe("hybrid");
  });

  it("should turn the epoch timestamp into an ISO date", () => {
    expect(toLeverJobs([leverPosting], "globex")[0]?.postedAt).toBe(
      new Date(1785000000000).toISOString()
    );
  });

  it("should leave the posted date unset when the posting has none", () => {
    const posting = { ...leverPosting, createdAt: undefined };

    expect(toLeverJobs([posting], "globex")[0]?.postedAt).toBeUndefined();
  });

  it("should leave the posted date unset for a date it cannot read", () => {
    const posting = { ...leverPosting, createdAt: "whenever" };

    expect(toLeverJobs([posting], "globex")[0]?.postedAt).toBeUndefined();
  });

  it("should keep the rest of the board's postings when one has a broken date", () => {
    const posting = { ...leverPosting, createdAt: { at: "noon" } };

    expect(toLeverJobs([posting, leverPosting], "globex")).toHaveLength(2);
  });

  it("should cap the description here too", () => {
    const posting = { ...leverPosting, descriptionPlain: "x".repeat(9000) };

    expect(toLeverJobs([posting], "globex")[0]?.description).toHaveLength(DESCRIPTION_CHARS);
  });

  it("should return nothing when the feed is not a list", () => {
    expect(toLeverJobs({ message: "no such account" }, "globex")).toEqual([]);
  });
});

describe("toAshbyJobs()", () => {
  it("should read a whole posting", () => {
    expect(toAshbyJobs({ jobs: [ashbyPosting] }, "linear")[0]).toEqual({
      source: "ats:ashby:linear",
      sourceId: "ash-1",
      title: "Web Engineer",
      company: "linear",
      location: "Lisbon, Remote",
      url: "https://jobs.ashbyhq.com/linear/ash-1",
      description: "Build the app",
      postedAt: "2026-08-01",
    });
  });

  it("should mark a remote posting as such next to its city", () => {
    expect(toAshbyJobs({ jobs: [ashbyPosting] }, "linear")[0]?.location).toBe("Lisbon, Remote");
  });

  it("should leave an on-site posting with just its city", () => {
    const posting = { ...ashbyPosting, isRemote: false };

    expect(toAshbyJobs({ jobs: [posting] }, "linear")[0]?.location).toBe("Lisbon");
  });

  it("should fall back to the apply link when the posting has no job link", () => {
    const posting = { ...ashbyPosting, jobUrl: undefined, applyUrl: "https://apply.example/1" };

    expect(toAshbyJobs({ jobs: [posting] }, "linear")[0]?.url).toBe("https://apply.example/1");
  });

  it("should prefer the job link when both are there", () => {
    const posting = { ...ashbyPosting, applyUrl: "https://apply.example/1" };

    expect(toAshbyJobs({ jobs: [posting] }, "linear")[0]?.url).toBe(
      "https://jobs.ashbyhq.com/linear/ash-1"
    );
  });

  it("should store no link as empty rather than as the string undefined", () => {
    const posting = { ...ashbyPosting, jobUrl: undefined, applyUrl: undefined };

    expect(toAshbyJobs({ jobs: [posting] }, "linear")[0]?.url).toBe("");
  });

  it("should cap the description here too", () => {
    const posting = { ...ashbyPosting, descriptionPlain: "x".repeat(9000) };

    expect(toAshbyJobs({ jobs: [posting] }, "linear")[0]?.description).toHaveLength(
      DESCRIPTION_CHARS
    );
  });

  it("should return nothing when the board answers with no jobs field", () => {
    expect(toAshbyJobs({}, "linear")).toEqual([]);
  });
});
