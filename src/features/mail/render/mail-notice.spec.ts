import { describe, expect, it } from "vitest";
import { mailNotice } from "#mail/render/mail-notice.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { MailVerdict } from "#mail/domain/mail-verdict.ts";


const mailItem = (fields: Partial<MailItem> = {}): MailItem => ({
  messageId: "<a@acme.com>",
  from: "Jane Doe <jane@acme.com>",
  subject: "Your application to Acme",
  text: "",
  ...fields,
});

const verdict = (fields: Partial<MailVerdict> = {}): MailVerdict => ({
  index: 0,
  category: "other",
  company: "Acme",
  gist: "They want to talk next week.",
  ...fields,
});

describe("mailNotice()", () => {
  it("should celebrate an interview invite, since that is the point of all this", () => {
    const notice = mailNotice(verdict({ category: "interview" }), mailItem());

    expect(notice).toContain("🎉 Looks like an interview invite!");
  });

  it("should name the company and the subject of an interview invite", () => {
    const notice = mailNotice(verdict({ category: "interview" }), mailItem());

    expect(notice).toContain("Acme: Your application to Acme");
  });

  it("should carry the classifier's gist of an interview invite", () => {
    const notice = mailNotice(verdict({ category: "interview" }), mailItem());

    expect(notice).toContain("They want to talk next week.");
  });

  it("should send the candidate to Gmail to answer an invite themselves", () => {
    const notice = mailNotice(verdict({ category: "interview" }), mailItem());

    expect(notice).toContain("The email is in Gmail — reply yourself.");
  });

  it("should fall back to the sender when the classifier named no company", () => {
    const notice = mailNotice(verdict({ category: "interview", company: undefined }), mailItem());

    expect(notice).toContain("Jane Doe <jane@acme.com>: Your application to Acme");
  });

  it("should report a rejection plainly", () => {
    const notice = mailNotice(verdict({ category: "rejection" }), mailItem());

    expect(notice).toBe("Rejection: Acme — Your application to Acme\nThey want to talk next week.");
  });

  it("should fall back to the sender on a rejection with no company", () => {
    const notice = mailNotice(verdict({ category: "rejection", company: undefined }), mailItem());

    expect(notice).toContain("Rejection: Jane Doe <jane@acme.com>");
  });

  it("should report a recruiter by the address they wrote from", () => {
    const notice = mailNotice(verdict({ category: "recruiter_outreach" }), mailItem());

    expect(notice).toContain("Recruiter reaching out: Jane Doe <jane@acme.com>");
  });

  it("should name the company on an outreach only through the sender", () => {
    const notice = mailNotice(verdict({ category: "recruiter_outreach" }), mailItem());

    expect(notice).toBe(
      "Recruiter reaching out: Jane Doe <jane@acme.com>\nYour application to Acme\nThey want to talk next week."
    );
  });

  it("should say nothing about a job digest", () => {
    expect(mailNotice(verdict({ category: "job_alert" }), mailItem())).toBeNull();
  });

  it("should say nothing about a newsletter", () => {
    expect(mailNotice(verdict({ category: "other" }), mailItem())).toBeNull();
  });

  it("should leave the gist line empty when the classifier wrote none", () => {
    const notice = mailNotice(verdict({ category: "rejection", gist: undefined }), mailItem());

    expect(notice).toBe("Rejection: Acme — Your application to Acme\n");
  });
});
