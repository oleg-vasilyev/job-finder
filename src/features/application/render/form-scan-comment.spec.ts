import { describe, expect, it } from "vitest";
import { formScanComment } from "#application/render/form-scan-comment.ts";


describe("formScanComment()", () => {
  describe("when the posting has no form we can read", () => {
    const outcome = { kind: "not-scannable", url: "https://linkedin.com/jobs/view/4055/" } as const;

    it("should say so plainly", () => {
      expect(formScanComment(outcome)).toContain("No auto-scannable form");
    });

    it("should link the posting, since that is where the form is filled by hand", () => {
      expect(formScanComment(outcome)).toContain("https://linkedin.com/jobs/view/4055/");
    });

    it("should carry the heading every form comment carries", () => {
      expect(formScanComment(outcome).startsWith("**Form answers**")).toBe(true);
    });
  });

  describe("when the form was opened but nothing was found on it", () => {
    const outcome = { kind: "no-fields", formUrl: "https://acme.io/apply" } as const;

    it("should say the fields could not be read", () => {
      expect(formScanComment(outcome)).toContain("Couldn't read fields from the form");
    });

    it("should link the form rather than the posting", () => {
      expect(formScanComment(outcome)).toContain("https://acme.io/apply");
    });
  });

  describe("when the scan failed", () => {
    const outcome = {
      kind: "failed",
      formUrl: "https://acme.io/apply",
      reason: "Timeout 45000ms exceeded",
    } as const;

    it("should name the reason, so a retry is an informed decision", () => {
      expect(formScanComment(outcome)).toContain("Timeout 45000ms exceeded");
    });

    it("should still link the form for filling by hand", () => {
      expect(formScanComment(outcome)).toContain("https://acme.io/apply");
    });
  });

  describe("when the fields were answered", () => {
    const answered = (answers: Array<{ label: string; answer: string; note?: string }>) =>
      formScanComment({ kind: "answered", fieldCount: answers.length, answers });

    it("should count the fields it drafted for", () => {
      expect(answered([{ label: "Full name", answer: "Alex Doe" }])).toContain("(1 fields");
    });

    it("should warn that the answers are drafts", () => {
      expect(answered([{ label: "Full name", answer: "Alex Doe" }])).toContain(
        "review before submitting"
      );
    });

    it("should write one line per answer", () => {
      const comment = answered([
        { label: "Full name", answer: "Alex Doe" },
        { label: "Email", answer: "alex@example.com" },
      ]);

      expect(comment).toContain("- **Full name:** Alex Doe\n- **Email:** alex@example.com");
    });

    it("should mark an unanswered field rather than leave the line looking finished", () => {
      expect(answered([{ label: "Salary", answer: "" }])).toContain("- **Salary:** —");
    });

    it("should carry the model's note about a field it could not answer", () => {
      const comment = answered([
        { label: "Salary", answer: "", note: "candidate must decide" },
      ]);

      expect(comment).toContain("- **Salary:** — _(candidate must decide)_");
    });

    it("should leave a note off a field that has none", () => {
      expect(answered([{ label: "Email", answer: "alex@example.com" }])).toContain(
        "- **Email:** alex@example.com"
      );
    });

    it("should not mark an answered field as blank", () => {
      expect(answered([{ label: "Email", answer: "alex@example.com" }])).not.toContain(":** —");
    });

    it("should report the count it was given, which is fields found, not answers written", () => {
      const comment = formScanComment({
        kind: "answered",
        fieldCount: 12,
        answers: [{ label: "Email", answer: "alex@example.com" }],
      });

      expect(comment).toContain("(12 fields");
    });

    it("should still write the heading when the model answered nothing", () => {
      expect(answered([])).toContain("**Form answers**");
    });
  });
});
