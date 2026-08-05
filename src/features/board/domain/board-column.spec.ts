import { describe, expect, it } from "vitest";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { columnForScore } from "#board/domain/board-column.ts";


const PREPARE = 75;

describe("columnForScore()", () => {
  it("should send a job above the threshold to the packager's column", () => {
    expect(columnForScore(80, PREPARE)).toBe(COLUMNS.inbox);
  });

  it("should send a job exactly at the threshold to the packager's column", () => {
    expect(columnForScore(75, PREPARE)).toBe(COLUMNS.inbox);
  });

  it("should send the score one below the threshold to the candidate's column", () => {
    expect(columnForScore(74, PREPARE)).toBe(COLUMNS.review);
  });

  it("should read the threshold from its argument, not from a default", () => {
    expect(columnForScore(80, 90)).toBe(COLUMNS.review);
  });

  it("should send a perfect score to the packager", () => {
    expect(columnForScore(100, PREPARE)).toBe(COLUMNS.inbox);
  });

  it("should send a zero to the candidate", () => {
    expect(columnForScore(0, PREPARE)).toBe(COLUMNS.review);
  });
});
