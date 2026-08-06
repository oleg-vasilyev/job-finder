import { describe, expect, it } from "vitest";
import { boundedScore, isScoreResult } from "#scoring/domain/score-result.ts";


describe("isScoreResult()", () => {
  it("should accept a result carrying both an id and a score", () => {
    expect(isScoreResult({ id: 1, score: 70 })).toBe(true);
  });

  it("should accept a full result as the prompt asks for it", () => {
    const result = {
      id: 4,
      score: 82,
      role_type: "ic",
      matched: ["React"],
      gaps: [],
      red_flags: [],
      summary: "Frontend lead at a product company.",
    };

    expect(isScoreResult(result)).toBe(true);
  });

  it("should reject a result with no id, which would write the score onto no job", () => {
    expect(isScoreResult({ score: 70 })).toBe(false);
  });

  it("should reject a result with no score", () => {
    expect(isScoreResult({ id: 1 })).toBe(false);
  });

  it("should reject an id the model sent as a string", () => {
    expect(isScoreResult({ id: "1", score: 70 })).toBe(false);
  });

  it("should reject a score the model sent as a string", () => {
    expect(isScoreResult({ id: 1, score: "70" })).toBe(false);
  });

  it("should reject null, which typeof calls an object", () => {
    expect(isScoreResult(null)).toBe(false);
  });

  it("should reject a bare string", () => {
    expect(isScoreResult("nope")).toBe(false);
  });

  it("should reject undefined", () => {
    expect(isScoreResult(undefined)).toBe(false);
  });

  it("should reject a number", () => {
    expect(isScoreResult(70)).toBe(false);
  });

  it("should accept a zero score, which is a real verdict rather than a missing one", () => {
    expect(isScoreResult({ id: 1, score: 0 })).toBe(true);
  });
});

describe("boundedScore()", () => {
  it("should pass a score inside the scale through", () => {
    expect(boundedScore(72)).toBe(72);
  });

  it("should keep the bottom of the scale", () => {
    expect(boundedScore(0)).toBe(0);
  });

  it("should keep the top of the scale", () => {
    expect(boundedScore(100)).toBe(100);
  });

  it("should pull a score above the scale back to the top", () => {
    expect(boundedScore(400)).toBe(100);
  });

  it("should pull a negative score up to the bottom", () => {
    expect(boundedScore(-20)).toBe(0);
  });

  it("should round a fractional score, the column being an integer", () => {
    expect(boundedScore(72.6)).toBe(73);
  });

  it("should round a fraction that sits just under the top down, not clamp it", () => {
    expect(boundedScore(99.2)).toBe(99);
  });
});
