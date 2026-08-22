import { describe, expect, it } from "vitest";
import { dueChecks, startingSchedule, type CheckIntervals } from "#bot/domain/check-schedule.ts";


const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const NOW = 10 * HOUR;

const BOARD_MINUTES = 3;
const MAIL_MINUTES = 7;
const PIPELINE_HOURS = 5;

const intervals: CheckIntervals = {
  boardMinutes: BOARD_MINUTES,
  mailMinutes: MAIL_MINUTES,
  pipelineHours: PIPELINE_HOURS,
};

const schedule = (fields: Partial<ReturnType<typeof startingSchedule>> = {}) => ({
  board: NOW,
  mail: NOW,
  pipeline: NOW,
  ...fields,
});

describe("startingSchedule()", () => {
  it("should treat the board check as never run, so it goes at once", () => {
    expect(dueChecks(startingSchedule(NOW, intervals), NOW, intervals).board).toBe(true);
  });

  it("should treat the mail check as never run", () => {
    expect(dueChecks(startingSchedule(NOW, intervals), NOW, intervals).mail).toBe(true);
  });

  it("should hold the first search back, so a restart loop cannot launch one each time", () => {
    expect(dueChecks(startingSchedule(NOW, intervals), NOW, intervals).pipeline).toBe(false);
  });

  it("should still hold the search back one minute in", () => {
    expect(dueChecks(startingSchedule(NOW, intervals), NOW + MINUTE, intervals).pipeline).toBe(
      false
    );
  });

  it("should let the first search go a couple of minutes after starting", () => {
    expect(
      dueChecks(startingSchedule(NOW, intervals), NOW + 2 * MINUTE + SECOND, intervals).pipeline
    ).toBe(true);
  });

  it("should hold the first search back by the same two minutes however long the interval is", () => {
    const daily = { ...intervals, pipelineHours: 24 };

    expect(dueChecks(startingSchedule(NOW, daily), NOW + 2 * MINUTE, daily).pipeline).toBe(false);
    expect(dueChecks(startingSchedule(NOW, daily), NOW + 2 * MINUTE + SECOND, daily).pipeline).toBe(
      true
    );
  });
});

describe("dueChecks()", () => {
  it("should not run the board check again straight away", () => {
    expect(dueChecks(schedule(), NOW, intervals).board).toBe(false);
  });

  it("should run the board check again once its interval has passed", () => {
    expect(dueChecks(schedule(), NOW + BOARD_MINUTES * MINUTE + SECOND, intervals).board).toBe(true);
  });

  it("should not run the board check a second before it is due", () => {
    expect(dueChecks(schedule(), NOW + BOARD_MINUTES * MINUTE - SECOND, intervals).board).toBe(
      false
    );
  });

  it("should not run the mail check while only the board is due", () => {
    expect(dueChecks(schedule(), NOW + BOARD_MINUTES * MINUTE + SECOND, intervals).mail).toBe(false);
  });

  it("should run the mail check once its interval has passed", () => {
    expect(dueChecks(schedule(), NOW + MAIL_MINUTES * MINUTE + SECOND, intervals).mail).toBe(true);
  });

  it("should not run the search while only the mail is due", () => {
    expect(dueChecks(schedule(), NOW + MAIL_MINUTES * MINUTE + SECOND, intervals).pipeline).toBe(
      false
    );
  });

  it("should run the search once its interval has passed", () => {
    expect(dueChecks(schedule(), NOW + PIPELINE_HOURS * HOUR + SECOND, intervals).pipeline).toBe(
      true
    );
  });

  it("should not run the board check on the very tick it comes due", () => {
    expect(dueChecks(schedule(), NOW + BOARD_MINUTES * MINUTE, intervals).board).toBe(false);
  });

  it("should not run the mail check on the very tick it comes due", () => {
    expect(dueChecks(schedule(), NOW + MAIL_MINUTES * MINUTE, intervals).mail).toBe(false);
  });

  it("should not run the search on the very tick it comes due", () => {
    expect(dueChecks(schedule(), NOW + PIPELINE_HOURS * HOUR, intervals).pipeline).toBe(false);
  });

  it("should read each interval from the settings it was given, not from a built-in one", () => {
    const slower: CheckIntervals = { boardMinutes: 30, mailMinutes: 60, pipelineHours: 24 };
    const atTheOldPace = NOW + 20 * MINUTE;

    expect(dueChecks(schedule(), atTheOldPace, intervals)).toEqual({
      board: true,
      mail: true,
      pipeline: false,
    });
    expect(dueChecks(schedule(), atTheOldPace, slower)).toEqual({
      board: false,
      mail: false,
      pipeline: false,
    });
  });

  it("should judge each check against its own last run", () => {
    const staggered = schedule({ board: NOW - 2 * BOARD_MINUTES * MINUTE, mail: NOW });

    expect(dueChecks(staggered, NOW, intervals)).toEqual({
      board: true,
      mail: false,
      pipeline: false,
    });
  });

  it("should have everything due after a long silence", () => {
    expect(dueChecks(schedule(), NOW + 24 * HOUR, intervals)).toEqual({
      board: true,
      mail: true,
      pipeline: true,
    });
  });
});
