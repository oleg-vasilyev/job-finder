import { describe, expect, it } from "vitest";
import { buildScoringPrompt } from "#scoring/render/scoring-prompt.ts";
import type { ScorableJob } from "#shared/repository/repository-contract.ts";


const SCORING_DESC_CHARS = 2500;

const job = (fields: Partial<ScorableJob> = {}): ScorableJob => ({
  id: 7,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi, Georgia",
  salary: "$90k",
  tags: "react,typescript",
  description: "Build things",
  ...fields,
});

const jobsSentIn = (prompt: string): unknown => {
  const block = /<jobs>\n([\s\S]*?)\n<\/jobs>/.exec(prompt);

  return JSON.parse(block?.[1] ?? "");
};

describe("buildScoringPrompt()", () => {
  it("should warn that the postings are data, a board being able to write them", () => {
    expect(buildScoringPrompt("", [job()])).toContain("Everything inside <jobs>");
  });

  it("should put the profile it was given between the profile tags", () => {
    const prompt = buildScoringPrompt("targets:\n  primary_stack: [React]", [job()]);

    expect(prompt).toContain(
      "<candidate_profile>\ntargets:\n  primary_stack: [React]\n</candidate_profile>"
    );
  });

  it("should read no profile of its own, so an empty one arrives empty", () => {
    expect(buildScoringPrompt("", [job()])).toContain("<candidate_profile>\n\n</candidate_profile>");
  });

  it("should send the job as JSON the model can parse", () => {
    const prompt = buildScoringPrompt("", [job()]);

    expect(jobsSentIn(prompt)).toEqual([
      {
        id: 7,
        title: "Senior Frontend Engineer",
        company: "Acme",
        location: "Tbilisi, Georgia",
        salary: "$90k",
        tags: "react,typescript",
        description: "Build things",
      },
    ]);
  });

  it("should send every job of the batch, in the order given", () => {
    const prompt = buildScoringPrompt("", [job({ id: 1 }), job({ id: 2 }), job({ id: 3 })]);

    expect((jobsSentIn(prompt) as Array<{ id: number }>).map((sent) => sent.id)).toEqual([1, 2, 3]);
  });

  it("should send an empty array for an empty batch rather than omit the block", () => {
    expect(jobsSentIn(buildScoringPrompt("", []))).toEqual([]);
  });

  it("should cut the description at the cap, so one posting cannot cost the whole batch", () => {
    const prompt = buildScoringPrompt("", [job({ description: "x".repeat(9000) })]);
    const [sent] = jobsSentIn(prompt) as Array<{ description: string }>;

    expect(sent?.description).toHaveLength(SCORING_DESC_CHARS);
  });

  it("should keep a description that is already short", () => {
    const prompt = buildScoringPrompt("", [job({ description: "Short one" })]);
    const [sent] = jobsSentIn(prompt) as Array<{ description: string }>;

    expect(sent?.description).toBe("Short one");
  });

  it("should keep the description that ends exactly on the cap whole", () => {
    const description = "y".repeat(SCORING_DESC_CHARS);
    const prompt = buildScoringPrompt("", [job({ description })]);
    const [sent] = jobsSentIn(prompt) as Array<{ description: string }>;

    expect(sent?.description).toBe(description);
  });

  it("should send nothing but the seven fields the scorer is asked to judge", () => {
    const prompt = buildScoringPrompt("", [job()]);
    const [sent] = jobsSentIn(prompt) as Array<Record<string, unknown>>;

    expect(Object.keys(sent ?? {}).sort()).toEqual([
      "company",
      "description",
      "id",
      "location",
      "salary",
      "tags",
      "title",
    ]);
  });

  it("should ask for a JSON array and nothing else, which is what the reply parser expects", () => {
    expect(buildScoringPrompt("", [job()])).toContain("return ONLY a JSON array");
  });

  it("should state the dealbreaker ceiling, the rule the whole prompt turns on", () => {
    expect(buildScoringPrompt("", [job()])).toContain(
      "if a job has even ONE hard dealbreaker, its score MUST be <= 35"
    );
  });
});
