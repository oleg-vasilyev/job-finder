import { describe, expect, it } from "vitest";
import { routeScore } from "#scoring/domain/score-routing.ts";


const REVIEW = 60;

describe("routeScore()", () => {
  it("should surface a score above the threshold", () => {
    expect(routeScore(61, REVIEW)).toBe("scored");
  });

  it("should surface a score exactly at the threshold, which is what >= means", () => {
    expect(routeScore(60, REVIEW)).toBe("scored");
  });

  it("should archive the score one below the threshold", () => {
    expect(routeScore(59, REVIEW)).toBe("archived");
  });

  it("should archive a zero", () => {
    expect(routeScore(0, REVIEW)).toBe("archived");
  });

  it("should surface a perfect score", () => {
    expect(routeScore(100, REVIEW)).toBe("scored");
  });

  it("should read the threshold from its argument, not from a default", () => {
    expect(routeScore(70, 80)).toBe("archived");
  });

  it("should surface everything when the threshold is zero", () => {
    expect(routeScore(0, 0)).toBe("scored");
  });
});
