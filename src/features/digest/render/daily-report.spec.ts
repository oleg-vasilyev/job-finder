import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RunTotals } from "#shared/repository/repository-contract.ts";


const BOARD_URL = "https://trello.com/b/board-789";

const percentageSpy = vi.fn();
const searchTallySpy = vi.fn();

vi.mock("#digest/render/percentage.ts", () => ({
  percentage: (part: number, whole: number) => percentageSpy(part, whole),
}));

vi.mock("#digest/render/search-tally.ts", () => ({
  searchTally: (passes: number) => searchTallySpy(passes),
}));

const { buildDailyReport } = await import("#digest/render/daily-report.ts");

const totals = (fields: Partial<RunTotals> = {}): RunTotals => ({
  passes: 96,
  fetched: 1200,
  relevant: 60,
  added: 14,
  boarded: 3,
  ...fields,
});

describe("buildDailyReport()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    percentageSpy.mockReturnValue("5.0%");
    searchTallySpy.mockReturnValue("96 searches");
  });

  it("should say the bot was off when no pass ran", () => {
    expect(buildDailyReport(totals({ passes: 0 }), 5, BOARD_URL)).toContain(
      "No searches ran in the last 24 hours"
    );
  });

  it("should point at the log when the bot was off", () => {
    expect(buildDailyReport(totals({ passes: 0 }), 5, BOARD_URL)).toContain("data/bot.log");
  });

  it("should not print a table of zeros when the bot was off", () => {
    expect(buildDailyReport(totals({ passes: 0 }), 5, BOARD_URL)).not.toContain("Postings seen");
  });

  it("should head the report with the period it covers", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain("Daily report — last 24 hours");
  });

  it("should report how much was seen, and across how many passes", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain(
      "Postings seen:    1200 across 96 searches"
    );
  });

  it("should count the passes with the tally, which owns the plural", () => {
    buildDailyReport(totals(), 5, BOARD_URL);

    expect(searchTallySpy).toHaveBeenCalledWith(96);
  });

  it("should report what the filter matched, with its share", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain("Matched filter:   60 (5.0%)");
  });

  it("should take the share of what was seen, not of what was added", () => {
    buildDailyReport(totals(), 5, BOARD_URL);

    expect(percentageSpy).toHaveBeenCalledWith(60, 1200);
  });

  it("should report what was new", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain("New to us:        14");
  });

  it("should report what reached the board", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain("Put on the board: 3");
  });

  it("should report how much is waiting for the candidate", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain(
      "Waiting for you on the board: 5"
    );
  });

  it("should link the board it was handed", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain(BOARD_URL);
  });

  it("should reassure on a day nothing cleared scoring", () => {
    expect(buildDailyReport(totals({ boarded: 0 }), 5, BOARD_URL)).toContain(
      "a quiet day, not a broken one"
    );
  });

  it("should put the quiet-day note between the numbers and what is waiting", () => {
    const report = buildDailyReport(totals({ boarded: 0 }), 5, BOARD_URL);

    expect(report).toContain(
      "Put on the board: 0\n\nNothing new cleared scoring — a quiet day, not a broken one.\n\nWaiting for you"
    );
  });

  it("should say nothing about a quiet day when something was boarded", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).not.toContain("quiet day");
  });

  it("should keep the numbers next to what is waiting when the day was not quiet", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL)).toContain(
      "Put on the board: 3\n\nWaiting for you"
    );
  });

  it("should lay the report out as a fixed block, so the columns line up", () => {
    expect(buildDailyReport(totals(), 5, BOARD_URL).split("\n")).toHaveLength(9);
  });
});
