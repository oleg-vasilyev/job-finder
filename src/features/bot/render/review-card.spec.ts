import { describe, expect, it } from "vitest";
import { reviewMessage } from "#bot/render/review-card.ts";
import type { ScoreAnalysis } from "#board/domain/score-analysis.ts";
import type { ReviewCard } from "#shared/repository/repository-contract.ts";


const job = (fields: Partial<ReviewCard> = {}): ReviewCard => ({
  id: 7,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi, Georgia",
  score: 82,
  score_json: null,
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  trello_card_id: "card-1",
  ...fields,
});

const analysis = (fields: Partial<ScoreAnalysis> = {}): ScoreAnalysis => ({
  summary: "A frontend lead role.",
  matched: [],
  gaps: [],
  redFlags: [],
  ...fields,
});

describe("reviewMessage()", () => {
  it("should lead with the score", () => {
    expect(reviewMessage(job(), analysis()).text).toContain("[82]");
  });

  it("should name the role and the company", () => {
    expect(reviewMessage(job(), analysis()).text).toContain(
      "Senior Frontend Engineer — Acme"
    );
  });

  it("should show the location on its own line, with a pin", () => {
    expect(reviewMessage(job(), analysis()).text).toContain("\n📍 Tbilisi, Georgia");
  });

  it("should leave the location line out when the posting stated none", () => {
    expect(reviewMessage(job({ location: "" }), analysis()).text).not.toContain("📍");
  });

  it("should carry the scorer's summary", () => {
    expect(reviewMessage(job(), analysis()).text).toContain("A frontend lead role.");
  });

  it("should leave the summary blank when the scorer wrote none", () => {
    expect(reviewMessage(job(), analysis({ summary: undefined })).text).toBe(
      "[82] Senior Frontend Engineer — Acme\n📍 Tbilisi, Georgia\n"
    );
  });

  it("should read as one message with the location between the title and the summary", () => {
    expect(reviewMessage(job(), analysis()).text).toBe(
      "[82] Senior Frontend Engineer — Acme\n📍 Tbilisi, Georgia\nA frontend lead role."
    );
  });

  it("should put all three buttons on one row", () => {
    expect(reviewMessage(job(), analysis()).keyboard).toHaveLength(1);
  });

  it("should link the posting", () => {
    const [row] = reviewMessage(job(), analysis()).keyboard;

    expect(row?.[0]).toEqual({ text: "🔗 Job", url: "https://boards.greenhouse.io/acme/jobs/4055" });
  });

  it("should carry the job id in the approve button", () => {
    const [row] = reviewMessage(job(), analysis()).keyboard;

    expect(row?.[1]?.callback_data).toBe("approve:7");
  });

  it("should carry the job id in the decline button", () => {
    const [row] = reviewMessage(job(), analysis()).keyboard;

    expect(row?.[2]?.callback_data).toBe("decline:7");
  });

  it("should caption the two answer buttons", () => {
    const [row] = reviewMessage(job(), analysis()).keyboard;

    expect(row?.slice(1).map((button) => button.text)).toEqual(["✅ Approve", "🚫 Decline"]);
  });

  it("should survive a job with no score yet", () => {
    expect(reviewMessage(job({ score: null }), analysis()).text).toContain("[null]");
  });
});
