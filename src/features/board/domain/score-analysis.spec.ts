import { describe, expect, it } from "vitest";
import { toScoreAnalysis } from "#board/domain/score-analysis.ts";


describe("toScoreAnalysis()", () => {
  it("should read the scorer's one-sentence summary", () => {
    expect(toScoreAnalysis('{"summary":"A frontend lead role."}').summary).toBe(
      "A frontend lead role."
    );
  });

  it("should read what matched", () => {
    expect(toScoreAnalysis('{"matched":["React","TypeScript"]}').matched).toEqual([
      "React",
      "TypeScript",
    ]);
  });

  it("should read the gaps", () => {
    expect(toScoreAnalysis('{"gaps":["Kubernetes"]}').gaps).toEqual(["Kubernetes"]);
  });

  it("should read the red flags out of their snake_case key", () => {
    expect(toScoreAnalysis('{"red_flags":["salary below floor"]}').redFlags).toEqual([
      "salary below floor",
    ]);
  });

  it("should read the role type out of its snake_case key", () => {
    expect(toScoreAnalysis('{"role_type":"em"}').roleType).toBe("em");
  });

  it("should read a whole verdict", () => {
    const analysis = toScoreAnalysis(
      '{"id":4,"score":82,"role_type":"ic","matched":["React"],"gaps":[],"red_flags":[],"summary":"Good fit."}'
    );

    expect(analysis).toEqual({
      summary: "Good fit.",
      matched: ["React"],
      gaps: [],
      redFlags: [],
      roleType: "ic",
    });
  });

  it("should treat a job with no verdict as an empty analysis", () => {
    expect(toScoreAnalysis(null)).toEqual({
      summary: undefined,
      matched: [],
      gaps: [],
      redFlags: [],
      roleType: undefined,
    });
  });

  it("should treat a missing list as an empty one", () => {
    expect(toScoreAnalysis("{}").matched).toEqual([]);
  });

  it("should leave a missing summary unset, so the card can decide what to show", () => {
    expect(toScoreAnalysis("{}").summary).toBeUndefined();
  });

  it("should ignore a summary the model sent as a number", () => {
    expect(toScoreAnalysis('{"summary":42}').summary).toBeUndefined();
  });

  it("should ignore a role type the model sent as an object", () => {
    expect(toScoreAnalysis('{"role_type":{"kind":"em"}}').roleType).toBeUndefined();
  });

  it("should ignore a list the model sent as a single string", () => {
    expect(toScoreAnalysis('{"matched":"React"}').matched).toEqual([]);
  });

  it("should read a list entry the model sent as a number", () => {
    expect(toScoreAnalysis('{"gaps":[7]}').gaps).toEqual(["7"]);
  });

  it("should treat a verdict that is not an object as an empty analysis", () => {
    expect(toScoreAnalysis('"just a string"').matched).toEqual([]);
  });

  it("should treat a null verdict as an empty analysis", () => {
    expect(toScoreAnalysis("null").matched).toEqual([]);
  });

  it("should refuse corrupted JSON rather than board a card of dashes", () => {
    expect(() => toScoreAnalysis("{not json")).toThrow();
  });
});
