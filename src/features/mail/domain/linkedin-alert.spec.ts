import { describe, expect, it } from "vitest";
import { alertJobIds, isLinkedInAlert } from "#mail/domain/linkedin-alert.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";


const alert = (fields: Partial<MailItem> = {}): MailItem => ({
  messageId: "<a@linkedin.com>",
  from: "LinkedIn <jobalerts-noreply@linkedin.com>",
  subject: "5 new jobs for you",
  text: "",
  ...fields,
});

describe("isLinkedInAlert()", () => {
  it("should recognise the job-alert sender", () => {
    expect(isLinkedInAlert("LinkedIn <jobalerts-noreply@linkedin.com>")).toBe(true);
  });

  it("should recognise the other jobs sender LinkedIn uses", () => {
    expect(isLinkedInAlert("jobs-noreply@linkedin.com")).toBe(true);
  });

  it("should not treat a message from a person at LinkedIn as an alert", () => {
    expect(isLinkedInAlert("recruiter@linkedin.com")).toBe(false);
  });

  it("should not treat a rejection from a company as an alert", () => {
    expect(isLinkedInAlert("no-reply@acme.com")).toBe(false);
  });

  // The address is matched anywhere in the header, so a sender that merely
  // contains it passes. Worth pinning: an alert is only ever mined for links,
  // so the cost of a false positive is a digest that is not classified.
  it("should accept an address that merely contains the alert sender", () => {
    expect(isLinkedInAlert("jobalerts-noreply@linkedin.com.example.test")).toBe(true);
  });

  it("should say no about an empty sender", () => {
    expect(isLinkedInAlert("")).toBe(false);
  });
});

describe("alertJobIds()", () => {
  it("should read a posting id out of the text part", () => {
    const mails = [alert({ text: "See https://www.linkedin.com/jobs/view/4055/" })];

    expect(alertJobIds(mails)).toEqual(["4055"]);
  });

  it("should read a posting id out of the HTML part", () => {
    const mails = [alert({ html: '<a href="https://linkedin.com/jobs/view/9001">Job</a>' })];

    expect(alertJobIds(mails)).toEqual(["9001"]);
  });

  it("should read the tracking form of the link LinkedIn actually sends", () => {
    const mails = [alert({ text: "https://www.linkedin.com/comm/jobs/view/4055/?trk=eml" })];

    expect(alertJobIds(mails)).toEqual(["4055"]);
  });

  it("should read every posting in one digest", () => {
    const mails = [
      alert({ text: "linkedin.com/jobs/view/1 and linkedin.com/jobs/view/2" }),
    ];

    expect(alertJobIds(mails)).toEqual(["1", "2"]);
  });

  it("should read across several digests", () => {
    const mails = [
      alert({ text: "linkedin.com/jobs/view/1" }),
      alert({ text: "linkedin.com/jobs/view/2" }),
    ];

    expect(alertJobIds(mails)).toEqual(["1", "2"]);
  });

  it("should name a posting once however many links point at it", () => {
    const mails = [
      alert({
        html: '<a href="https://linkedin.com/comm/jobs/view/4055/?trk=a">x</a>',
        text: "https://www.linkedin.com/jobs/view/4055/",
      }),
    ];

    expect(alertJobIds(mails)).toEqual(["4055"]);
  });

  it("should keep the order the postings were first seen in", () => {
    const mails = [
      alert({
        text: "linkedin.com/jobs/view/9 linkedin.com/jobs/view/3 linkedin.com/jobs/view/9",
      }),
    ];

    expect(alertJobIds(mails)).toEqual(["9", "3"]);
  });

  it("should read both parts of a digest, not only the HTML one", () => {
    const mails = [
      alert({
        html: "linkedin.com/jobs/view/1",
        text: "linkedin.com/jobs/view/2",
      }),
    ];

    expect(alertJobIds(mails)).toEqual(["1", "2"]);
  });

  it("should keep the two parts apart, so an id does not run into the next line", () => {
    const mails = [alert({ html: "linkedin.com/jobs/view/1", text: "23 new jobs this week" })];

    expect(alertJobIds(mails)).toEqual(["1"]);
  });

  it("should find nothing in a digest with no job links", () => {
    expect(alertJobIds([alert({ text: "Your weekly summary" })])).toEqual([]);
  });

  it("should find nothing in an empty batch", () => {
    expect(alertJobIds([])).toEqual([]);
  });

  it("should ignore a LinkedIn link that is not a posting", () => {
    const mails = [alert({ text: "https://www.linkedin.com/company/acme/" })];

    expect(alertJobIds(mails)).toEqual([]);
  });

  it("should survive a digest with no HTML part at all", () => {
    const mails = [alert({ text: "linkedin.com/jobs/view/7" })];

    expect(alertJobIds(mails)).toEqual(["7"]);
  });
});
