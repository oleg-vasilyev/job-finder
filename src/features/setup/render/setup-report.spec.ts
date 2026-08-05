import { describe, expect, it } from "vitest";
import { closingLines, headingLines, stepLines } from "#setup/render/setup-report.ts";
import type { StepReport } from "#setup/domain/setup-run.ts";


const report = (fields: Partial<StepReport> = {}): StepReport => ({
  index: 1,
  total: 10,
  title: "Node version",
  outcome: { done: true, detail: "Node 24.13.0" },
  ...fields,
});

describe("stepLines()", () => {
  it("should print a finished step on one line", () => {
    expect(stepLines(report())).toEqual(["[1/10] Node version: Node 24.13.0"]);
  });

  it("should show where in the run the step is", () => {
    expect(stepLines(report({ index: 7, total: 10 }))[0]).toContain("[7/10]");
  });

  it("should name the step", () => {
    expect(stepLines(report())[0]).toContain("Node version");
  });

  it("should say what the step found", () => {
    expect(stepLines(report())[0]).toContain("Node 24.13.0");
  });

  it("should follow a blocked step with a blank line and its to-do list", () => {
    const blockedStep = report({
      outcome: { done: false, detail: "too old", todo: ["Install Node 24", "Run setup again"] },
    });

    expect(stepLines(blockedStep)).toEqual([
      "[1/10] Node version: too old",
      "",
      "  → Install Node 24",
      "  → Run setup again",
    ]);
  });

  it("should still print the line of a blocked step with nothing to do", () => {
    const blockedStep = report({ outcome: { done: false, detail: "too old" } });

    expect(stepLines(blockedStep)).toEqual(["[1/10] Node version: too old", ""]);
  });

  it("should not print a blank line after a step that finished", () => {
    expect(stepLines(report())).toHaveLength(1);
  });
});

describe("closingLines()", () => {
  it("should tell the user where to pick up when the wizard stopped", () => {
    expect(closingLines(3)).toEqual([
      "Stopped at step 3. Do the above, then run `npm run setup` again.",
    ]);
  });

  it("should name the two commands when everything is done", () => {
    expect(closingLines(0)).toEqual([
      "All set. Two commands from here:",
      "  npm start      — run the bot (approval buttons, /add, inbox watching)",
      "  npm run search — search for jobs once, right now",
    ]);
  });

  it("should treat stopping at the first step as stopping", () => {
    expect(closingLines(1)[0]).toContain("Stopped at step 1");
  });
});

describe("headingLines()", () => {
  it("should underline the heading to its own width", () => {
    expect(headingLines("Job Finder setup")).toEqual([
      "",
      "Job Finder setup",
      "────────────────",
    ]);
  });

  it("should open with a blank line, so it stands off the prompt", () => {
    expect(headingLines("Setup")[0]).toBe("");
  });

  it("should match the rule to the text it underlines", () => {
    expect(headingLines("Setup")[2]).toHaveLength("Setup".length);
  });
});
