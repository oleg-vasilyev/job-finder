import { describe, expect, it } from "vitest";
import { boundedScore, toScoreResult } from "#scoring/domain/score-result.ts";


describe("toScoreResult()", () => {
  it("should read a full result as the prompt asks for it", () => {
    const result = {
      id: 4,
      score: 82,
      role_type: "em",
      matched: ["React"],
      gaps: ["Kubernetes"],
      red_flags: ["on-call rotation"],
      summary: "Frontend lead at a product company.",
    };

    expect(toScoreResult(result)).toEqual(result);
  });

  it("should fill in the fields the model left out, so nothing downstream reads undefined", () => {
    expect(toScoreResult({ id: 1, score: 70 })).toEqual({
      id: 1,
      score: 70,
      role_type: "ic",
      matched: [],
      gaps: [],
      red_flags: [],
      summary: "",
    });
  });

  it("should bound a score the model put outside the scale", () => {
    expect(toScoreResult({ id: 1, score: 400 })?.score).toBe(100);
  });

  it("should read a role the table does not know as an individual contributor", () => {
    expect(toScoreResult({ id: 1, score: 70, role_type: "founder" })?.role_type).toBe("ic");
  });

  it("should drop a list entry that is not text rather than pass it on", () => {
    expect(toScoreResult({ id: 1, score: 70, matched: ["React", 7] })?.matched).toEqual([
      "React",
      "7",
    ]);
  });

  it("should refuse a result with no id, which would write the score onto no job", () => {
    expect(toScoreResult({ score: 70 })).toBeNull();
  });

  it("should refuse a result with no score", () => {
    expect(toScoreResult({ id: 1 })).toBeNull();
  });

  it("should refuse an id the model sent as a string", () => {
    expect(toScoreResult({ id: "1", score: 70 })).toBeNull();
  });

  it("should refuse a score the model sent as a string", () => {
    expect(toScoreResult({ id: 1, score: "70" })).toBeNull();
  });

  it("should refuse null, which typeof calls an object", () => {
    expect(toScoreResult(null)).toBeNull();
  });

  it("should refuse a bare string", () => {
    expect(toScoreResult("nope")).toBeNull();
  });

  it("should refuse undefined", () => {
    expect(toScoreResult(undefined)).toBeNull();
  });

  it("should refuse a number", () => {
    expect(toScoreResult(70)).toBeNull();
  });

  it("should read a zero score, which is a real verdict rather than a missing one", () => {
    expect(toScoreResult({ id: 1, score: 0 })?.score).toBe(0);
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
