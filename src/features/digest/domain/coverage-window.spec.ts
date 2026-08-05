import { describe, expect, it } from "vitest";
import { coverageStart } from "#digest/domain/coverage-window.ts";


describe("coverageStart()", () => {
  it("should look back exactly one day", () => {
    expect(coverageStart(new Date("2026-08-05T11:00:00.000Z"))).toBe("2026-08-04 11:00:00");
  });

  it("should write the timestamp the way SQLite stores one", () => {
    expect(coverageStart(new Date("2026-08-05T11:00:00.000Z"))).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
    );
  });

  it("should drop the milliseconds, which the rows do not carry", () => {
    expect(coverageStart(new Date("2026-08-05T11:00:00.789Z"))).toBe("2026-08-04 11:00:00");
  });

  it("should keep the seconds", () => {
    expect(coverageStart(new Date("2026-08-05T11:00:42.000Z"))).toBe("2026-08-04 11:00:42");
  });

  it("should cross the month boundary backwards", () => {
    expect(coverageStart(new Date("2026-09-01T06:00:00.000Z"))).toBe("2026-08-31 06:00:00");
  });

  it("should cross the year boundary backwards", () => {
    expect(coverageStart(new Date("2027-01-01T00:00:00.000Z"))).toBe("2026-12-31 00:00:00");
  });

  it("should move with the moment it was given, not with the wall clock", () => {
    expect(coverageStart(new Date("2026-08-05T23:30:00.000Z"))).toBe("2026-08-04 23:30:00");
  });
});
