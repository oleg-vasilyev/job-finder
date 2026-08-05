import { describe, expect, it } from "vitest";
import { localDay } from "#digest/domain/local-day.ts";


describe("localDay()", () => {
  it("should write the day as YYYY-MM-DD", () => {
    expect(localDay(new Date(2026, 7, 5, 11, 30))).toBe("2026-08-05");
  });

  it("should count months from one, the way a person writes them", () => {
    expect(localDay(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("should pad a single-digit month", () => {
    expect(localDay(new Date(2026, 8, 5))).toBe("2026-09-05");
  });

  it("should pad a single-digit day", () => {
    expect(localDay(new Date(2026, 10, 3))).toBe("2026-11-03");
  });

  it("should leave a two-digit month alone", () => {
    expect(localDay(new Date(2026, 11, 25))).toBe("2026-12-25");
  });

  it("should read the local day, not the UTC one, late in the evening", () => {
    const lateLocalEvening = new Date(2026, 7, 5, 23, 59);

    expect(localDay(lateLocalEvening)).toBe("2026-08-05");
  });

  it("should read the local day just after midnight", () => {
    expect(localDay(new Date(2026, 7, 6, 0, 1))).toBe("2026-08-06");
  });
});
