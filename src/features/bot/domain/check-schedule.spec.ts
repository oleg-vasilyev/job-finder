import { describe, expect, it } from "vitest";
import { dueChecks, startingSchedule } from "#bot/domain/check-schedule.ts";


const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const NOW = 10 * HOUR;

const schedule = (fields: Partial<ReturnType<typeof startingSchedule>> = {}) => ({
  board: NOW,
  mail: NOW,
  pipeline: NOW,
  ...fields,
});

describe("startingSchedule()", () => {
  it("should treat the board check as never run, so it goes at once", () => {
    expect(dueChecks(startingSchedule(NOW), NOW).board).toBe(true);
  });

  it("should treat the mail check as never run", () => {
    expect(dueChecks(startingSchedule(NOW), NOW).mail).toBe(true);
  });

  it("should hold the first search back, so a restart loop cannot launch one each time", () => {
    expect(dueChecks(startingSchedule(NOW), NOW).pipeline).toBe(false);
  });

  it("should still hold the search back one minute in", () => {
    expect(dueChecks(startingSchedule(NOW), NOW + MINUTE).pipeline).toBe(false);
  });

  it("should let the first search go a couple of minutes after starting", () => {
    expect(dueChecks(startingSchedule(NOW), NOW + 2 * MINUTE + SECOND).pipeline).toBe(true);
  });
});

describe("dueChecks()", () => {
  it("should not run the board check again straight away", () => {
    expect(dueChecks(schedule(), NOW).board).toBe(false);
  });

  it("should run the board check again after a minute", () => {
    expect(dueChecks(schedule(), NOW + MINUTE + SECOND).board).toBe(true);
  });

  it("should not run the board check a second before it is due", () => {
    expect(dueChecks(schedule(), NOW + MINUTE - SECOND).board).toBe(false);
  });

  it("should not run the mail check after a minute", () => {
    expect(dueChecks(schedule(), NOW + MINUTE).mail).toBe(false);
  });

  it("should run the mail check after twenty minutes", () => {
    expect(dueChecks(schedule(), NOW + 20 * MINUTE + SECOND).mail).toBe(true);
  });

  it("should not run the search after twenty minutes", () => {
    expect(dueChecks(schedule(), NOW + 20 * MINUTE).pipeline).toBe(false);
  });

  it("should run the search after two hours", () => {
    expect(dueChecks(schedule(), NOW + 2 * HOUR + SECOND).pipeline).toBe(true);
  });

  it("should not run the board check on the very tick it comes due", () => {
    expect(dueChecks(schedule(), NOW + MINUTE).board).toBe(false);
  });

  it("should not run the mail check on the very tick it comes due", () => {
    expect(dueChecks(schedule(), NOW + 20 * MINUTE).mail).toBe(false);
  });

  it("should not run the search on the very tick it comes due", () => {
    expect(dueChecks(schedule(), NOW + 2 * HOUR).pipeline).toBe(false);
  });

  it("should judge each check against its own last run", () => {
    const staggered = schedule({ board: NOW - 2 * MINUTE, mail: NOW });

    expect(dueChecks(staggered, NOW)).toEqual({ board: true, mail: false, pipeline: false });
  });

  it("should have everything due after a long silence", () => {
    expect(dueChecks(schedule(), NOW + 24 * HOUR)).toEqual({
      board: true,
      mail: true,
      pipeline: true,
    });
  });
});
