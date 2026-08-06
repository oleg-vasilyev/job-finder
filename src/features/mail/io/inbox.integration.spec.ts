import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { isLinkedInAlert, alertJobIds } from "#mail/domain/linkedin-alert.ts";
import { buildClassifierPrompt } from "#mail/render/classifier-prompt.ts";
import { ImapFlowStub } from "#mail/io/imapflow.stub.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";


const FIRST_UID = 101;

const imap = new ImapFlowStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();
const sleeping = new SleepStub();

vi.mock("imapflow", () => imap.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/timing/sleep.ts", () => sleeping.module);

const { readUnseenMail } = await import("#mail/io/inbox.ts");

const AUTH = { user: "someone@gmail.com", pass: "app-password" };

const sample = (name: string): Buffer =>
  readFileSync(join(import.meta.dirname, "mail-samples", name));

const inboxHolding = (...names: string[]): void => {
  const uids = names.map((_, offset) => FIRST_UID + offset);

  imap.searchSpy.mockResolvedValue(uids);
  imap.fetchOneSpy.mockImplementation((uid) => {
    const name = names[uid - FIRST_UID];

    return Promise.resolve(name ? { source: sample(name) } : null);
  });
};

const mailFrom = async (name: string): Promise<MailItem> => {
  inboxHolding(name);

  const mails = await readUnseenMail(AUTH);

  return mails[0]!;
};

describe("readUnseenMail() against real messages", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    imap.reset();
    sleeping.sleepSpy.mockResolvedValue(undefined);
    repository.mail.wasProcessed.mockReturnValue(false);
  });

  it("should decode a quoted-printable body, soft line breaks and all", async () => {
    const item = await mailFrom("rejection-quoted-printable.eml");

    expect(item.text).toContain("we won’t be moving forward with your application");
  });

  it("should decode a subject written as an encoded word", async () => {
    const item = await mailFrom("interview-html-only.eml");

    expect(item.subject).toBe("Interview — Frontend Tech Lead");
  });

  it("should still give the classifier a body when the mail carries no plain part", async () => {
    const item = await mailFrom("interview-html-only.eml");

    expect(item.text).toContain("Frontend Tech Lead");
  });

  it("should keep the html apart from the text, since only the alert reader wants it", async () => {
    const item = await mailFrom("interview-html-only.eml");

    expect(item.html).toContain("<strong>Frontend Tech Lead</strong>");
    expect(item.text).not.toContain("<strong>");
  });

  it("should read no html at all for a mail that has none", async () => {
    const item = await mailFrom("rejection-quoted-printable.eml");

    expect(item.html).toBeUndefined();
  });

  it("should recognise a job alert by the sender the header actually carries", async () => {
    const item = await mailFrom("linkedin-alert.eml");

    expect(isLinkedInAlert(item.from)).toBe(true);
  });

  it("should not mistake a company's mail for an alert", async () => {
    const item = await mailFrom("rejection-quoted-printable.eml");

    expect(isLinkedInAlert(item.from)).toBe(false);
  });

  it("should find every posting in a digest whose html arrives base64", async () => {
    const item = await mailFrom("linkedin-alert.eml");

    expect(alertJobIds([item])).toEqual(["4055123456", "4066789012", "4077000111"]);
  });

  it("should key a mail on the message id as written, brackets included", async () => {
    await mailFrom("rejection-quoted-printable.eml");

    expect(repository.mail.wasProcessed).toHaveBeenCalledWith("<2026080609.rejection@acme.test>");
  });

  it("should key a mail on its uid when the sender wrote no message id", async () => {
    const item = await mailFrom("newsletter-no-message-id.eml");

    expect(item.messageId).toBe(`uid-${String(FIRST_UID)}`);
  });

  it("should hand the classifier a prompt with the mail readable in it", async () => {
    const item = await mailFrom("rejection-quoted-printable.eml");

    const prompt = buildClassifierPrompt([item], []);

    expect(prompt).toContain("Update on your application to Acme GmbH");
    expect(prompt).toContain("we won’t be moving forward");
  });

  it("should read an inbox of mixed shapes without one of them spoiling the next", async () => {
    inboxHolding("rejection-quoted-printable.eml", "linkedin-alert.eml");

    const mails = await readUnseenMail(AUTH);

    expect(mails.map((item) => item.subject)).toEqual([
      "Update on your application to Acme GmbH",
      "“Senior Frontend Engineer”: 3 new jobs",
    ]);
  });
});
