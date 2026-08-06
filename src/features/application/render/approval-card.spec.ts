import { describe, expect, it } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { approvalCard } from "#application/render/approval-card.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const CARD_URL = "https://trello.com/c/short1";

const job = (fields: Partial<JobRecord> = {}): JobRecord => ({
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi, Georgia",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "",
  salary: "",
  tags: "",
  posted_at: null,
  found_at: "2026-08-01",
  status: JobStatus.OnBoard,
  score: 82,
  score_json: null,
  trello_card_id: "card-1",
  package_dir: "out/packages/7-acme",
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

describe("approvalCard()", () => {
  it("should lead with the score, so the decision starts from it", () => {
    expect(approvalCard(job(), CARD_URL).text).toContain("Ready to approve: [82]");
  });

  it("should name the role and the company", () => {
    expect(approvalCard(job(), CARD_URL).text).toContain("Senior Frontend Engineer — Acme");
  });

  it("should say what is waiting on the card", () => {
    expect(approvalCard(job(), CARD_URL).text).toContain(
      "CV, cover letter and form answers are on the card"
    );
  });

  it("should survive a job with no score, rather than omit the line", () => {
    expect(approvalCard(job({ score: null }), CARD_URL).text).toContain("[null]");
  });

  it("should link the posting", () => {
    const [links] = approvalCard(job(), CARD_URL).keyboard;

    expect(links?.[0]?.url).toBe("https://boards.greenhouse.io/acme/jobs/4055");
  });

  it("should link the Trello card it was handed, not one it built itself", () => {
    const [links] = approvalCard(job(), CARD_URL).keyboard;

    expect(links?.[1]?.url).toBe(CARD_URL);
  });

  it("should put both links on the first row and both answers on the second", () => {
    const { keyboard } = approvalCard(job(), CARD_URL);

    expect(keyboard.map((row) => row.length)).toEqual([2, 2]);
  });

  it("should carry the job id in the applied button, so the tap knows what it answered", () => {
    const [, answers] = approvalCard(job(), CARD_URL).keyboard;

    expect(answers?.[0]?.callback_data).toBe("done:7");
  });

  it("should carry the job id in the cancel button too", () => {
    const [, answers] = approvalCard(job(), CARD_URL).keyboard;

    expect(answers?.[1]?.callback_data).toBe("cancel:7");
  });

  it("should give the link buttons no callback data — a URL button never calls back", () => {
    const [links] = approvalCard(job(), CARD_URL).keyboard;

    expect(links?.map((button) => button.callback_data)).toEqual([undefined, undefined]);
  });

  it("should give the answer buttons no URL", () => {
    const [, answers] = approvalCard(job(), CARD_URL).keyboard;

    expect(answers?.map((button) => button.url)).toEqual([undefined, undefined]);
  });

  it("should caption every button", () => {
    const { keyboard } = approvalCard(job(), CARD_URL);

    expect(keyboard.flat().map((button) => button.text)).toEqual([
      "🔗 Job",
      "📋 Trello card",
      "✅ Applied",
      "🚫 Cancel",
    ]);
  });
});
