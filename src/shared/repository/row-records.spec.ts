import { beforeEach, describe, expect, it, vi } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { ColumnValuesStub } from "#shared/repository/column-values.stub.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const values = new ColumnValuesStub();

const fingerprintSpy = vi.fn<(job: RawJob) => string>();

vi.mock("#shared/repository/column-values.ts", () => values.module);

vi.mock("#shared/repository/job-fingerprint.ts", () => ({
  fingerprint: (job: RawJob) => fingerprintSpy(job),
}));

const {
  toActiveApplication,
  toArchivedListing,
  toBoardCandidate,
  toBoardListing,
  toEnrichTarget,
  toInsertValues,
  toJobRecord,
  toJobSummary,
  toReviewCard,
  toRunTotals,
  toScorableJob,
  toStatusCount,
} = await import("#shared/repository/row-records.ts");

const namedRow = (...columns: string[]): Record<string, unknown> =>
  Object.fromEntries(columns.map((column) => [column, column]));

const jobRow = namedRow(
  "id",
  "fingerprint",
  "source",
  "source_id",
  "title",
  "company",
  "location",
  "url",
  "description",
  "salary",
  "tags",
  "posted_at",
  "found_at",
  "status",
  "score",
  "score_json",
  "trello_card_id",
  "package_dir",
  "applied_at",
  "approval_notified_at"
);

const storedJobRow = { ...jobRow, status: JobStatus.Scored };

const rawJob = (fields: Partial<RawJob> = {}): RawJob => ({
  source: "remotive",
  title: "Frontend Engineer",
  company: "Acme",
  url: "https://example.com/1",
  ...fields,
});

describe("the row mappers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    values.passThrough();
  });

  it("should map a whole job row column by column", () => {
    expect(toJobRecord(storedJobRow)).toEqual({
      id: "id",
      fingerprint: "fingerprint",
      source: "source",
      source_id: "source_id",
      title: "title",
      company: "company",
      location: "location",
      url: "url",
      description: "description",
      salary: "salary",
      tags: "tags",
      posted_at: "posted_at",
      found_at: "found_at",
      status: JobStatus.Scored,
      score: "score",
      score_json: "score_json",
      trello_card_id: "trello_card_id",
      package_dir: "package_dir",
      applied_at: "applied_at",
      approval_notified_at: "approval_notified_at",
    });
  });

  it("should read the job id as a number and the title as text", () => {
    toJobRecord(storedJobRow);

    expect(values.columnsReadAsNumber()).toEqual(["id"]);
    expect(values.columnsReadAsText()).toContain("title");
  });

  it("should read a score as nullable, since an unscored job has none", () => {
    toJobRecord(storedJobRow);

    expect(values.nullableNumSpy).toHaveBeenCalledWith("score");
  });

  it("should map only what the scorer is given", () => {
    expect(toScorableJob(jobRow)).toEqual({
      id: "id",
      title: "title",
      company: "company",
      location: "location",
      salary: "salary",
      tags: "tags",
      description: "description",
    });
  });

  it("should map what a board card is built from", () => {
    expect(toBoardCandidate(jobRow)).toEqual({
      id: "id",
      title: "title",
      company: "company",
      location: "location",
      salary: "salary",
      url: "url",
      source: "source",
      score: "score",
      score_json: "score_json",
    });
  });

  it("should map what a review card is built from, including its Trello card", () => {
    expect(toReviewCard(jobRow)).toEqual({
      id: "id",
      title: "title",
      company: "company",
      location: "location",
      score: "score",
      score_json: "score_json",
      url: "url",
      trello_card_id: "trello_card_id",
    });
  });

  it("should map the summary a duplicate check reads", () => {
    expect(toJobSummary(storedJobRow)).toEqual({
      id: "id",
      title: "title",
      company: "company",
      status: JobStatus.Scored,
    });
  });

  it("should map an enrichment target to the id and the page to fetch", () => {
    expect(toEnrichTarget(jobRow)).toEqual({ id: "id", url: "url" });
  });

  it("should map an active application to what the status report prints", () => {
    expect(toActiveApplication(jobRow)).toEqual({
      id: "id",
      title: "title",
      company: "company",
    });
  });

  it("should map a board listing to what the tool prints", () => {
    expect(toBoardListing(jobRow)).toEqual({
      id: "id",
      title: "title",
      company: "company",
      location: "location",
      score: "score",
    });
  });

  it("should map an archived listing, which carries the scorer's reasoning", () => {
    expect(toArchivedListing(jobRow)).toEqual({
      title: "title",
      company: "company",
      location: "location",
      score: "score",
      score_json: "score_json",
    });
  });

  it("should map a status tally", () => {
    expect(toStatusCount({ ...namedRow("count"), status: JobStatus.Scored })).toEqual({
      status: JobStatus.Scored,
      count: "count",
    });
  });
});

describe("toRunTotals()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    values.passThrough();
  });

  it("should map every column of the funnel", () => {
    const row = namedRow("passes", "fetched", "relevant", "added", "boarded");

    expect(toRunTotals(row)).toEqual({
      passes: "passes",
      fetched: "fetched",
      relevant: "relevant",
      added: "added",
      boarded: "boarded",
    });
  });

  it("should report zeros when no pass has been recorded yet", () => {
    values.numSpy.mockReturnValue(0);

    expect(toRunTotals(undefined)).toEqual({
      passes: 0,
      fetched: 0,
      relevant: 0,
      added: 0,
      boarded: 0,
    });
  });

  it("should read every column as a number, since the report sums them", () => {
    toRunTotals(undefined);

    expect(values.numSpy).toHaveBeenCalledTimes(5);
  });
});

describe("toInsertValues()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fingerprintSpy.mockReturnValue("acme|frontend engineer");
  });

  it("should lead with the fingerprint, which is the column the insert dedups on", () => {
    expect(toInsertValues(rawJob())[0]).toBe("acme|frontend engineer");
  });

  it("should build that fingerprint from the job it was handed", () => {
    const job = rawJob();

    toInsertValues(job);

    expect(fingerprintSpy).toHaveBeenCalledWith(job);
  });

  it("should place every column in the order the statement lists them", () => {
    const job = rawJob({
      sourceId: "abc",
      location: "Remote",
      description: "Work here",
      salary: "100k",
      tags: ["react", "remote"],
      postedAt: "2026-01-01",
    });

    expect(toInsertValues(job)).toEqual([
      "acme|frontend engineer",
      "remotive",
      "abc",
      "Frontend Engineer",
      "Acme",
      "Remote",
      "https://example.com/1",
      "Work here",
      "100k",
      "react,remote",
      "2026-01-01",
    ]);
  });

  it("should trim the title, because a scraped one carries padding", () => {
    expect(toInsertValues(rawJob({ title: "  Frontend  " }))[3]).toBe("Frontend");
  });

  it("should trim the company for the same reason", () => {
    expect(toInsertValues(rawJob({ company: " Acme " }))[4]).toBe("Acme");
  });

  it("should trim the location too", () => {
    expect(toInsertValues(rawJob({ location: " Tbilisi " }))[5]).toBe("Tbilisi");
  });

  it("should store an empty location rather than null, since the column has a default", () => {
    expect(toInsertValues(rawJob())[5]).toBe("");
  });

  it("should store a missing source id as null, so the unique index still works", () => {
    expect(toInsertValues(rawJob())[2]).toBeNull();
  });

  it("should store a missing posted date as null, not as an empty date", () => {
    expect(toInsertValues(rawJob())[10]).toBeNull();
  });

  it("should join the tags with commas, which is how the column stores them", () => {
    expect(toInsertValues(rawJob({ tags: ["a", "b"] }))[9]).toBe("a,b");
  });

  it("should store no tags as an empty string", () => {
    expect(toInsertValues(rawJob())[9]).toBe("");
  });

  it("should store an empty description rather than undefined", () => {
    expect(toInsertValues(rawJob())[7]).toBe("");
  });

  it("should store an unstated salary as empty, since most postings omit it", () => {
    expect(toInsertValues(rawJob())[8]).toBe("");
  });

  it("should cap the description so one posting cannot bloat the file", () => {
    const long = "x".repeat(9000);

    expect(String(toInsertValues(rawJob({ description: long }))[7])).toHaveLength(8000);
  });

  it("should leave a description under the cap alone", () => {
    expect(toInsertValues(rawJob({ description: "short" }))[7]).toBe("short");
  });

  it("should not trim the url, which is matched against verbatim", () => {
    expect(toInsertValues(rawJob({ url: " https://example.com/1" }))[6]).toBe(
      " https://example.com/1"
    );
  });
});
