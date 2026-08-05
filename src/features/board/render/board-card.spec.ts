import { describe, expect, it } from "vitest";
import { boardCard } from "#board/render/board-card.ts";
import type { ScoreAnalysis } from "#board/domain/score-analysis.ts";
import type { BoardCandidate } from "#shared/repository/repository-contract.ts";


const job = (fields: Partial<BoardCandidate> = {}): BoardCandidate => ({
  id: 7,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi, Georgia",
  salary: "$90k",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  source: "greenhouse",
  score: 82,
  score_json: null,
  ...fields,
});

const analysis = (fields: Partial<ScoreAnalysis> = {}): ScoreAnalysis => ({
  summary: "A frontend lead role at a product company.",
  matched: ["React", "TypeScript"],
  gaps: ["Kubernetes"],
  redFlags: [],
  roleType: "ic",
  ...fields,
});

describe("boardCard()", () => {
  it("should lead the title with the score, so the column sorts by eye", () => {
    expect(boardCard(job(), 82, analysis()).title).toBe(
      "[82] Senior Frontend Engineer — Acme"
    );
  });

  it("should take the score it was handed, not the one on the row", () => {
    expect(boardCard(job({ score: 10 }), 82, analysis()).title).toContain("[82]");
  });

  it("should carry the job id, which is how the bot is told about a card", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain("**Job ID:** #7");
  });

  it("should link the posting", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain(
      "**Link:** https://boards.greenhouse.io/acme/jobs/4055"
    );
  });

  it("should name the location", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain(
      "**Location:** Tbilisi, Georgia"
    );
  });

  it("should dash a location the posting did not state", () => {
    expect(boardCard(job({ location: "" }), 82, analysis()).description).toContain(
      "**Location:** —"
    );
  });

  it("should name the salary", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain("**Salary:** $90k");
  });

  it("should say a missing salary was not listed rather than dash it", () => {
    expect(boardCard(job({ salary: "" }), 82, analysis()).description).toContain(
      "**Salary:** not listed"
    );
  });

  it("should name the source, so a board full of one site is visible", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain("**Source:** greenhouse");
  });

  it("should carry the scorer's summary", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain(
      "**Summary:** A frontend lead role at a product company."
    );
  });

  it("should dash a summary the scorer did not write", () => {
    expect(boardCard(job(), 82, analysis({ summary: undefined })).description).toContain(
      "**Summary:** —"
    );
  });

  it("should join what matched", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain(
      "**Matched:** React, TypeScript"
    );
  });

  it("should dash an empty match list", () => {
    expect(boardCard(job(), 82, analysis({ matched: [] })).description).toContain(
      "**Matched:** —"
    );
  });

  it("should join the gaps", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain("**Gaps:** Kubernetes");
  });

  it("should dash an empty gap list", () => {
    expect(boardCard(job(), 82, analysis({ gaps: [] })).description).toContain("**Gaps:** —");
  });

  it("should join the red flags", () => {
    const flagged = analysis({ redFlags: ["salary below floor", "foreign language"] });

    expect(boardCard(job(), 82, flagged).description).toContain(
      "**Red flags:** salary below floor, foreign language"
    );
  });

  it("should say there are none rather than dash an empty red-flag list", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain("**Red flags:** none");
  });

  it("should spell out a manager role", () => {
    expect(boardCard(job(), 82, analysis({ roleType: "em" })).description).toContain(
      "**Role type:** Engineering Manager"
    );
  });

  it("should call anything else an individual contributor", () => {
    expect(boardCard(job(), 82, analysis({ roleType: "ic" })).description).toContain(
      "**Role type:** IC"
    );
  });

  it("should call a job with no stated role type an individual contributor", () => {
    expect(boardCard(job(), 82, analysis({ roleType: undefined })).description).toContain(
      "**Role type:** IC"
    );
  });

  it("should separate the posting's facts from the scorer's verdict by a blank line", () => {
    expect(boardCard(job(), 82, analysis()).description).toContain(
      "**Source:** greenhouse\n\n**Summary:**"
    );
  });

  it("should put each field on its own line", () => {
    const lines = boardCard(job(), 82, analysis()).description.split("\n");

    expect(lines).toHaveLength(11);
  });
});
