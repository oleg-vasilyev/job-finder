import { beforeEach, describe, expect, it, vi } from "vitest";


const localDaySpy = vi.fn();

vi.mock("#digest/domain/local-day.ts", () => ({
  localDay: (now: Date) => localDaySpy(now),
}));

const { isReportDue } = await import("#digest/domain/report-due.ts");

const at = (hour: number): Date => new Date(2026, 7, 5, hour, 0);

describe("isReportDue()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    localDaySpy.mockReturnValue("2026-08-05");
  });

  it("should not be due before the reporting hour", () => {
    expect(isReportDue(at(10), undefined)).toBe(false);
  });

  it("should be due exactly on the reporting hour", () => {
    expect(isReportDue(at(11), undefined)).toBe(true);
  });

  it("should still be due later in the day", () => {
    expect(isReportDue(at(23), undefined)).toBe(true);
  });

  it("should not be due at the start of the day", () => {
    expect(isReportDue(at(0), undefined)).toBe(false);
  });

  it("should not be due again on a day it already went out", () => {
    expect(isReportDue(at(11), "2026-08-05")).toBe(false);
  });

  it("should be due again the next day", () => {
    localDaySpy.mockReturnValue("2026-08-06");

    expect(isReportDue(at(11), "2026-08-05")).toBe(true);
  });

  it("should be due when it has never gone out", () => {
    expect(isReportDue(at(12), undefined)).toBe(true);
  });

  it("should compare against the local day of the moment it was given", () => {
    const now = at(12);

    isReportDue(now, undefined);

    expect(localDaySpy).toHaveBeenCalledWith(now);
  });

  it("should not work out the day at all before the reporting hour", () => {
    isReportDue(at(9), undefined);

    expect(localDaySpy).not.toHaveBeenCalled();
  });
});
