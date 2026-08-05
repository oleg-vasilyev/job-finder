import { describe, expect, it } from "vitest";
import { buildRunDigest, type RunSummary } from "#digest/render/run-digest.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";


const BOARD_URL = "https://trello.com/b/board-789";
const PREPARE = 75;

const boardedJob = (fields: Partial<BoardedJob> = {}): BoardedJob => ({
  id: 7,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  score: 82,
  summary: "A frontend lead role.",
  list: "Inbox",
  ...fields,
});

const summary = (fields: Partial<RunSummary> = {}): RunSummary => ({
  newJobs: 14,
  scored: 3,
  archived: 11,
  packaged: 1,
  boarded: [boardedJob()],
  ...fields,
});

describe("buildRunDigest()", () => {
  it("should lead with the funnel of the pass", () => {
    expect(buildRunDigest(summary(), PREPARE, BOARD_URL)).toContain(
      "Radar: +14 new jobs, 3 of interest on the board, 11 archived."
    );
  });

  it("should link the board", () => {
    expect(buildRunDigest(summary(), PREPARE, BOARD_URL)).toContain(`Board: ${BOARD_URL}`);
  });

  it("should head the spotlight with the threshold that earned it", () => {
    expect(buildRunDigest(summary(), PREPARE, BOARD_URL)).toContain("Hot (score ≥ 75):");
  });

  it("should spotlight a job that cleared the threshold", () => {
    expect(buildRunDigest(summary(), PREPARE, BOARD_URL)).toContain(
      "• [82] Senior Frontend Engineer — Acme (Tbilisi)\n  A frontend lead role.\n  https://boards.greenhouse.io/acme/jobs/4055"
    );
  });

  it("should spotlight a job exactly at the threshold", () => {
    const boarded = [boardedJob({ score: 75 })];

    expect(buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL)).toContain("[75]");
  });

  it("should leave out a job below the threshold", () => {
    const boarded = [boardedJob({ score: 74 })];

    expect(buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL)).not.toContain("[74]");
  });

  it("should leave the spotlight out entirely when nothing cleared the threshold", () => {
    const boarded = [boardedJob({ score: 60 })];

    expect(buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL)).not.toContain("Hot (score");
  });

  it("should still report the funnel when nothing cleared the threshold", () => {
    const boarded = [boardedJob({ score: 60 })];

    expect(buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL)).toContain("Radar: +14");
  });

  it("should spotlight at most six jobs, so the message stays a message", () => {
    const boarded = Array.from({ length: 9 }, (_, index) => boardedJob({ id: index }));
    const digest = buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL);

    expect(digest.split("• ")).toHaveLength(7);
  });

  it("should keep the boarded order rather than re-sort it", () => {
    const boarded = [boardedJob({ company: "First" }), boardedJob({ company: "Second" })];
    const digest = buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL);

    expect(digest.indexOf("First")).toBeLessThan(digest.indexOf("Second"));
  });

  it("should mark a job whose location the posting never stated", () => {
    const boarded = [boardedJob({ location: "" })];

    expect(buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL)).toContain("Acme (?)");
  });

  it("should read the threshold from its argument, not from a default", () => {
    const boarded = [boardedJob({ score: 82 })];

    expect(buildRunDigest(summary({ boarded }), 90, BOARD_URL)).not.toContain("Hot (score");
  });

  it("should separate the funnel, the spotlight and the link by blank lines", () => {
    const boarded = [boardedJob({ score: 60 })];

    expect(buildRunDigest(summary({ boarded }), PREPARE, BOARD_URL)).toBe(
      `Radar: +14 new jobs, 3 of interest on the board, 11 archived.\n\nBoard: ${BOARD_URL}`
    );
  });
});
