import { describe, expect, it } from "vitest";
import { toMailVerdicts } from "#mail/domain/mail-verdict.ts";
import { MailCategory } from "#mail/domain/mail-states.ts";


const asked = (mails: number, ...offered: number[]) => ({ mails, offered: new Set(offered) });

const first = (reply: unknown, mails = 1, ...offered: number[]) =>
  toMailVerdicts(reply, asked(mails, ...offered))[0];

describe("toMailVerdicts()", () => {
  it("should read a whole verdict", () => {
    expect(
      toMailVerdicts(
        [
          {
            index: 0,
            category: MailCategory.Interview,
            company: "Acme",
            matched_job_id: 7,
            gist: "They want to talk.",
          },
        ],
        asked(1, 7)
      )
    ).toEqual([
      {
        index: 0,
        category: MailCategory.Interview,
        company: "Acme",
        matched_job_id: 7,
        gist: "They want to talk.",
      },
    ]);
  });

  it("should refuse a reply that is not a list", () => {
    expect(toMailVerdicts({ index: 0 }, asked(1))).toEqual([]);
  });

  it("should refuse a reply the model wrote as prose", () => {
    expect(toMailVerdicts("all of these are rejections", asked(1))).toEqual([]);
  });

  it("should drop a verdict pointing past the mail it was given", () => {
    expect(toMailVerdicts([{ index: 5, category: MailCategory.Other }], asked(2))).toEqual([]);
  });

  it("should drop a verdict pointing before the first mail", () => {
    expect(toMailVerdicts([{ index: -1, category: MailCategory.Other }], asked(2))).toEqual([]);
  });

  it("should drop a verdict whose index is not a whole number", () => {
    expect(toMailVerdicts([{ index: 1.5, category: MailCategory.Other }], asked(3))).toEqual([]);
  });

  it("should drop a verdict whose index came back as text", () => {
    expect(toMailVerdicts([{ index: "0", category: MailCategory.Other }], asked(1))).toEqual([]);
  });

  it("should keep the verdicts around a dropped one", () => {
    const verdicts = toMailVerdicts(
      [
        { index: 9, category: MailCategory.Other },
        { index: 1, category: MailCategory.Other },
      ],
      asked(2)
    );

    expect(verdicts.map((verdict) => verdict.index)).toEqual([1]);
  });

  it("should forget a job id the classifier was never offered", () => {
    expect(first([{ index: 0, matched_job_id: 999 }], 1, 7)?.matched_job_id).toBeUndefined();
  });

  it("should keep a job id that was offered", () => {
    expect(first([{ index: 0, matched_job_id: 7 }], 1, 7)?.matched_job_id).toBe(7);
  });

  it("should forget a job id when nothing was in flight at all", () => {
    expect(first([{ index: 0, matched_job_id: 7 }])?.matched_job_id).toBeUndefined();
  });

  it("should forget a job id the model sent as text", () => {
    expect(first([{ index: 0, matched_job_id: "7" }], 1, 7)?.matched_job_id).toBeUndefined();
  });

  it("should read a category it knows", () => {
    expect(first([{ index: 0, category: MailCategory.Rejection }])?.category).toBe(
      MailCategory.Rejection
    );
  });

  it("should file a category it does not know under other, rather than move a card on it", () => {
    expect(first([{ index: 0, category: "urgent_action_required" }])?.category).toBe(
      MailCategory.Other
    );
  });

  it("should file a missing category under other", () => {
    expect(first([{ index: 0 }])?.category).toBe(MailCategory.Other);
  });

  it("should drop a company the model sent as something other than text", () => {
    expect(first([{ index: 0, company: 42 }])?.company).toBeUndefined();
  });

  it("should drop a gist that is not text", () => {
    expect(first([{ index: 0, gist: ["a", "b"] }])?.gist).toBeUndefined();
  });

  it("should survive an entry that is not an object", () => {
    expect(toMailVerdicts(["rejection"], asked(1))).toEqual([]);
  });
});
