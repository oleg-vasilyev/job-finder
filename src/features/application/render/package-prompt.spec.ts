import { describe, expect, it } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { buildPackagePrompt } from "#application/render/package-prompt.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const PACKAGE_DESC_CHARS = 6000;

const job = (fields: Partial<JobRecord> = {}): JobRecord => ({
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi, Georgia",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "Build things",
  salary: "$90k",
  tags: "react",
  posted_at: null,
  found_at: "2026-08-01",
  status: JobStatus.OnBoard,
  score: 82,
  score_json: '{"score":82,"red_flags":[]}',
  trello_card_id: "card-1",
  package_dir: null,
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

const jobSentIn = (prompt: string): Record<string, unknown> => {
  const block = /<job>\n([\s\S]*?)\n<\/job>/.exec(prompt);

  return JSON.parse(block?.[1] ?? "") as Record<string, unknown>;
};

describe("buildPackagePrompt()", () => {
  it("should warn that the posting is data, whoever wrote it being a stranger", () => {
    expect(buildPackagePrompt("", job())).toContain("Everything inside <job>");
  });

  it("should put the profile it was given between the profile tags", () => {
    const prompt = buildPackagePrompt("identity:\n  name: Alex", job());

    expect(prompt).toContain("<candidate_profile>\nidentity:\n  name: Alex\n</candidate_profile>");
  });

  it("should read no profile of its own, so an empty one arrives empty", () => {
    expect(buildPackagePrompt("", job())).toContain(
      "<candidate_profile>\n\n</candidate_profile>"
    );
  });

  it("should send the job as JSON the model can parse", () => {
    expect(jobSentIn(buildPackagePrompt("", job()))).toEqual({
      title: "Senior Frontend Engineer",
      company: "Acme",
      location: "Tbilisi, Georgia",
      description: "Build things",
      score_analysis: '{"score":82,"red_flags":[]}',
    });
  });

  it("should hand over the scoring analysis, so the letter can answer the red flags", () => {
    const prompt = buildPackagePrompt("", job({ score_json: '{"red_flags":["salary"]}' }));

    expect(jobSentIn(prompt)["score_analysis"]).toBe('{"red_flags":["salary"]}');
  });

  it("should send a null analysis as null rather than omit the field", () => {
    const prompt = buildPackagePrompt("", job({ score_json: null }));

    expect(jobSentIn(prompt)["score_analysis"]).toBeNull();
  });

  it("should not send the URL, which the model has no use for", () => {
    expect(Object.keys(jobSentIn(buildPackagePrompt("", job())))).not.toContain("url");
  });

  it("should cut the description at the cap", () => {
    const prompt = buildPackagePrompt("", job({ description: "x".repeat(9000) }));

    expect(jobSentIn(prompt)["description"]).toHaveLength(PACKAGE_DESC_CHARS);
  });

  it("should keep a description that ends exactly on the cap whole", () => {
    const description = "y".repeat(PACKAGE_DESC_CHARS);
    const prompt = buildPackagePrompt("", job({ description }));

    expect(jobSentIn(prompt)["description"]).toBe(description);
  });

  it("should keep a short description as it is", () => {
    const prompt = buildPackagePrompt("", job({ description: "Short" }));

    expect(jobSentIn(prompt)["description"]).toBe("Short");
  });

  it("should forbid inventing facts, the rule the whole package rests on", () => {
    expect(buildPackagePrompt("", job())).toContain("IRON RULE: use only facts from the profile");
  });

  it("should keep the target company out of the CV, so only the letter names it", () => {
    expect(buildPackagePrompt("", job())).toContain(
      "Do NOT mention the target company anywhere in the CV"
    );
  });

  it("should ask for a JSON object and nothing else, which is what the reply parser expects", () => {
    expect(buildPackagePrompt("", job())).toContain("Return ONLY a JSON object, no markdown");
  });

  it("should spell out the shape the tailoring is read back as", () => {
    expect(buildPackagePrompt("", job())).toContain(
      '{"language":"en","headline":"...","summary":"..."'
    );
  });
});
