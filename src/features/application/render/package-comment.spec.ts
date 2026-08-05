import { describe, expect, it } from "vitest";
import { copy } from "#application/copy.en.ts";
import { formAnswersFile, packageComment } from "#application/render/package-comment.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


const tailoring = (fields: Partial<Tailoring> = {}): Tailoring => ({
  language: "en",
  headline: "Frontend Lead",
  summary: "Ten years of frontend.",
  skills: {},
  experience: [],
  cover_letter: "Dear Acme,\n\nI would like to apply.",
  form_answers: { why_us: "Because.", notice_period: "One month" },
  ...fields,
});

describe("packageComment()", () => {
  it("should open with the prefix a re-attach finds the old comment by", () => {
    expect(packageComment(tailoring()).startsWith(copy.packageCommentPrefix)).toBe(true);
  });

  it("should say the comment was written by the bot", () => {
    expect(packageComment(tailoring())).toContain("(auto-generated)");
  });

  it("should carry the cover letter whole, newlines and all", () => {
    expect(packageComment(tailoring())).toContain("Dear Acme,\n\nI would like to apply.");
  });

  it("should list every form answer", () => {
    const comment = packageComment(tailoring());

    expect(comment).toContain("- **why_us**: Because.\n- **notice_period**: One month");
  });

  it("should keep the answers in the order the model gave them", () => {
    const comment = packageComment(tailoring());

    expect(comment.indexOf("why_us")).toBeLessThan(comment.indexOf("notice_period"));
  });

  it("should still label both sections when there are no answers", () => {
    expect(packageComment(tailoring({ form_answers: {} }))).toContain("**Form answers:**");
  });

  it("should label the letter, so the two sections are told apart on a phone", () => {
    expect(packageComment(tailoring())).toContain("**Cover letter:**");
  });
});

describe("formAnswersFile()", () => {
  it("should write one entry per answer", () => {
    expect(formAnswersFile(tailoring())).toBe(
      "**why_us**: Because.\n\n**notice_period**: One month"
    );
  });

  it("should separate the entries by a blank line, which is what makes it readable", () => {
    expect(formAnswersFile(tailoring())).toContain("\n\n");
  });

  it("should write an empty file when the model answered nothing", () => {
    expect(formAnswersFile(tailoring({ form_answers: {} }))).toBe("");
  });

  it("should carry a multi-line answer as it came", () => {
    const withLines = tailoring({ form_answers: { why_us: "One.\nTwo." } });

    expect(formAnswersFile(withLines)).toBe("**why_us**: One.\nTwo.");
  });
});
