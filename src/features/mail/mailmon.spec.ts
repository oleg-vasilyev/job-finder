import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClaudeCliStub } from "#shared/claude-cli/claude-cli.stub.ts";
import { JsonReplyStub } from "#shared/claude-cli/json-reply.stub.ts";
import { EnvStub } from "#shared/config/env.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import { BoardListsStub } from "#shared/trello/board-lists.stub.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { MailVerdict } from "#mail/domain/mail-verdict.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const claude = new ClaudeCliStub();
const jsonReply = new JsonReplyStub();
const env = new EnvStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();
const telegram = new TelegramClientStub();
const trello = new TrelloClientStub();
const boardLists = new BoardListsStub();

const cardMoveForSpy = vi.fn();
const isLinkedInAlertSpy = vi.fn();
const ingestAlertJobsSpy = vi.fn();
const readUnseenMailSpy = vi.fn();
const buildClassifierPromptSpy = vi.fn();
const mailNoticeSpy = vi.fn();

vi.mock("#shared/claude-cli/claude-cli.ts", () => claude.module);

vi.mock("#shared/claude-cli/json-reply.ts", () => jsonReply.module);

vi.mock("#shared/config/env.ts", () => env.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#shared/trello/board-lists.ts", () => boardLists.module);

vi.mock("#mail/domain/card-move.ts", () => ({
  cardMoveFor: (category: string) => cardMoveForSpy(category),
}));

vi.mock("#mail/domain/linkedin-alert.ts", () => ({
  isLinkedInAlert: (from: string) => isLinkedInAlertSpy(from),
}));

vi.mock("#mail/io/alert-jobs.ts", () => ({
  ingestAlertJobs: (alerts: unknown) => ingestAlertJobsSpy(alerts),
}));

vi.mock("#mail/io/inbox.ts", () => ({
  readUnseenMail: (auth: unknown) => readUnseenMailSpy(auth),
}));

vi.mock("#mail/render/classifier-prompt.ts", () => ({
  buildClassifierPrompt: (mails: unknown, activeJobs: unknown) =>
    buildClassifierPromptSpy(mails, activeJobs),
}));

vi.mock("#mail/render/mail-notice.ts", () => ({
  mailNotice: (verdict: unknown, mailItem: unknown) => mailNoticeSpy(verdict, mailItem),
}));

const loadMailmon = async () => {
  vi.resetModules();

  return import("#mail/mailmon.ts");
};

const CREDENTIALS = { GMAIL_USER: "someone@gmail.com", GMAIL_APP_PASSWORD: "app-password" };

const mailItem = (fields: Partial<MailItem> = {}): MailItem => ({
  messageId: "<a@acme.com>",
  from: "Jane Doe <jane@acme.com>",
  subject: "Your application to Acme",
  text: "We would like to talk.",
  ...fields,
});

const verdict = (fields: Partial<MailVerdict> = {}): MailVerdict => ({
  index: 0,
  category: "rejection",
  ...fields,
});

const job = (fields: Partial<JobRecord> = {}): JobRecord =>
  ({
    id: 7,
    title: "Senior Frontend Engineer",
    company: "Acme",
    trello_card_id: "card-1",
    ...fields,
  }) as JobRecord;

const resetAll = (): void => {
  vi.clearAllMocks();

  env.loadEnvSpy.mockReturnValue(CREDENTIALS);
  readUnseenMailSpy.mockResolvedValue([mailItem()]);
  isLinkedInAlertSpy.mockReturnValue(false);
  ingestAlertJobsSpy.mockResolvedValue(0);
  buildClassifierPromptSpy.mockReturnValue("the prompt");
  claude.askClaudeSpy.mockReturnValue("[]");
  jsonReply.parseJsonReplySpy.mockReturnValue([verdict()]);
  cardMoveForSpy.mockReturnValue(null);
  mailNoticeSpy.mockReturnValue(null);
  repository.jobs.activeApplications.mockReturnValue([]);
  repository.jobs.byId.mockReturnValue(job());
  telegram.sendTelegramSpy.mockResolvedValue(undefined);
  trello.trelloSpy.mockResolvedValue({});
  boardLists.listIdByNameSpy.mockResolvedValue("list-interview");
};

describe("checkMail()", () => {
  beforeEach(resetAll);

  it("should log under its own scope", async () => {
    await loadMailmon();

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("mailmon");
  });

  it("should skip the whole check when Gmail is not configured", async () => {
    env.loadEnvSpy.mockReturnValue({});

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(readUnseenMailSpy).not.toHaveBeenCalled();
  });

  it("should say why it skipped", async () => {
    env.loadEnvSpy.mockReturnValue({});

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.infoSpy).toHaveBeenCalledWith(
      "GMAIL_USER/GMAIL_APP_PASSWORD not set — skipping"
    );
  });

  it("should skip when the password is missing even though the user is set", async () => {
    env.loadEnvSpy.mockReturnValue({ GMAIL_USER: "someone@gmail.com" });

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(readUnseenMailSpy).not.toHaveBeenCalled();
  });

  it("should read the inbox with the configured credentials", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(readUnseenMailSpy).toHaveBeenCalledWith({
      user: "someone@gmail.com",
      pass: "app-password",
    });
  });

  it("should say so when there is no new mail", async () => {
    readUnseenMailSpy.mockResolvedValue([]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.infoSpy).toHaveBeenCalledWith("no new mail");
  });

  it("should not classify anything when there is no new mail", async () => {
    readUnseenMailSpy.mockResolvedValue([]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(claude.askClaudeSpy).not.toHaveBeenCalled();
  });

  it("should mine a LinkedIn digest for postings rather than classify it", async () => {
    const alert = mailItem({ messageId: "<alert@linkedin.com>" });
    readUnseenMailSpy.mockResolvedValue([alert]);
    isLinkedInAlertSpy.mockReturnValue(true);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(ingestAlertJobsSpy).toHaveBeenCalledWith([alert]);
  });

  it("should not spend a model call on a run of digests alone", async () => {
    readUnseenMailSpy.mockResolvedValue([mailItem()]);
    isLinkedInAlertSpy.mockReturnValue(true);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(claude.askClaudeSpy).not.toHaveBeenCalled();
  });

  it("should mark a digest done, so it is not mined twice", async () => {
    readUnseenMailSpy.mockResolvedValue([mailItem({ messageId: "<alert@linkedin.com>" })]);
    isLinkedInAlertSpy.mockReturnValue(true);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.mail.markProcessed).toHaveBeenCalledWith("<alert@linkedin.com>");
  });

  it("should report a run that was digests only", async () => {
    readUnseenMailSpy.mockResolvedValue([mailItem()]);
    isLinkedInAlertSpy.mockReturnValue(true);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.infoSpy).toHaveBeenCalledWith("processed 1 mails (alerts only)");
  });

  it("should not touch the alert reader when no digest arrived", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(ingestAlertJobsSpy).not.toHaveBeenCalled();
  });

  it("should classify only the messages that are not digests", async () => {
    const regular = mailItem({ messageId: "<b@acme.com>", from: "jane@acme.com" });
    readUnseenMailSpy.mockResolvedValue([mailItem({ from: "alerts@linkedin" }), regular]);
    isLinkedInAlertSpy.mockImplementation((from: string) => from === "alerts@linkedin");

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(buildClassifierPromptSpy.mock.calls[0]?.[0]).toEqual([regular]);
  });

  it("should offer the classifier the applications in flight", async () => {
    const active = [{ id: 7, title: "Senior Frontend Engineer", company: "Acme" }];
    repository.jobs.activeApplications.mockReturnValue(active);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(buildClassifierPromptSpy.mock.calls[0]?.[1]).toBe(active);
  });

  it("should cap how many applications it offers", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.jobs.activeApplications).toHaveBeenCalledWith(60);
  });

  it("should send the built prompt to the model", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(claude.promptGiven()).toBe("the prompt");
  });

  it("should parse the model's reply rather than read it directly", async () => {
    claude.askClaudeSpy.mockReturnValue("```json\n[]\n```");

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(jsonReply.parseJsonReplySpy).toHaveBeenCalledWith("```json\n[]\n```");
  });

  it("should mark a classified message done", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.mail.markProcessed).toHaveBeenCalledWith("<a@acme.com>");
  });

  it("should act on no card for a verdict pointing at a message that is not in the batch", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ index: 9 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.jobs.setStatus).not.toHaveBeenCalled();
  });

  it("should mark a message the classifier said nothing about, or it is re-read for days", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.mail.markProcessed).toHaveBeenCalledWith("<a@acme.com>");
  });

  it("should say in the log which message the classifier passed over", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.warnSpy).toHaveBeenCalledWith(
      'classifier said nothing about "Your application to Acme" — treating it as read'
    );
  });

  it("should mark a message the classifier did speak for once, not twice", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.mail.markProcessed).toHaveBeenCalledTimes(1);
  });

  it("should send no notice about a message the classifier said nothing about", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
  });

  it("should look up the application the classifier matched", async () => {
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 7 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.jobs.byId).toHaveBeenCalledWith(7);
  });

  it("should ignore a job id the classifier was never offered", async () => {
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 999 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.jobs.byId).not.toHaveBeenCalled();
  });

  it("should still process a mail whose match it refused, rather than see it again", async () => {
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 999 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.mail.markProcessed).toHaveBeenCalled();
  });

  it("should not look up an application the classifier could not match", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: null })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.jobs.byId).not.toHaveBeenCalled();
  });

  it("should ask where the verdict's category sends the card", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ category: "interview" })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(cardMoveForSpy).toHaveBeenCalledWith("interview");
  });

  it("should move the matched card into the column the domain chose", async () => {
    cardMoveForSpy.mockReturnValue({ column: "Interview", status: "interview" });
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 7 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(trello.trelloSpy).toHaveBeenCalledWith("/cards/card-1", "PUT", {
      idList: "list-interview",
    });
  });

  it("should resolve the column by the name the domain gave", async () => {
    cardMoveForSpy.mockReturnValue({ column: "Interview", status: "interview" });
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 7 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(boardLists.listIdByNameSpy).toHaveBeenCalledWith("Interview");
  });

  it("should record the application's new status", async () => {
    cardMoveForSpy.mockReturnValue({ column: "Interview", status: "interview" });
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 7 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.jobs.setStatus).toHaveBeenCalledWith(7, "interview");
  });

  it("should move nothing when the category moves nothing", async () => {
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 7 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should move nothing when the classifier matched no application", async () => {
    cardMoveForSpy.mockReturnValue({ column: "Interview", status: "interview" });

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should not stumble over an application that is not there", async () => {
    cardMoveForSpy.mockReturnValue({ column: "Interview", status: "interview" });

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.errorSpy).not.toHaveBeenCalled();
  });

  it("should move nothing when the matched application has no card", async () => {
    cardMoveForSpy.mockReturnValue({ column: "Interview", status: "interview" });
    repository.jobs.byId.mockReturnValue(job({ trello_card_id: null }));
    repository.jobs.activeApplications.mockReturnValue([{ id: 7, title: "T", company: "Acme" }]);
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ matched_job_id: 7 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should tell the candidate what the rendering says", async () => {
    mailNoticeSpy.mockReturnValue("Rejection: Acme");

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(telegram.textSent()).toBe("Rejection: Acme");
  });

  it("should render the notice from the verdict and its message", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(mailNoticeSpy).toHaveBeenCalledWith(verdict(), mailItem());
  });

  it("should stay silent when the rendering has nothing to say", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
  });

  it("should carry on to the next message after one action fails", async () => {
    mailNoticeSpy.mockReturnValue("a notice");
    telegram.sendTelegramSpy.mockRejectedValueOnce(new Error("telegram is down"));
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict({ index: 0 }), verdict({ index: 0 })]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(telegram.sendTelegramSpy).toHaveBeenCalledTimes(2);
  });

  it("should name the message whose action failed, and why", async () => {
    mailNoticeSpy.mockReturnValue("a notice");
    telegram.sendTelegramSpy.mockRejectedValue(new Error("telegram is down"));

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.errorSpy).toHaveBeenCalledWith(
      'action for "Your application to Acme" failed — telegram is down'
    );
  });

  it("should keep a message marked done even when its action failed", async () => {
    mailNoticeSpy.mockReturnValue("a notice");
    telegram.sendTelegramSpy.mockRejectedValue(new Error("telegram is down"));

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(repository.mail.markProcessed).toHaveBeenCalledWith("<a@acme.com>");
  });

  it("should report how much mail the run went through", async () => {
    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.infoSpy).toHaveBeenCalledWith("processed 1 mails");
  });

  it("should count the digests in the run's total too", async () => {
    readUnseenMailSpy.mockResolvedValue([
      mailItem({ from: "alerts@linkedin" }),
      mailItem({ messageId: "<b@acme.com>", from: "jane@acme.com" }),
    ]);
    isLinkedInAlertSpy.mockImplementation((from: string) => from === "alerts@linkedin");
    jsonReply.parseJsonReplySpy.mockReturnValue([]);

    const { checkMail } = await loadMailmon();
    await checkMail();

    expect(logger.infoSpy).toHaveBeenCalledWith("processed 2 mails");
  });

  it("should not read any mail merely because the module was imported", async () => {
    await loadMailmon();

    expect(readUnseenMailSpy).not.toHaveBeenCalled();
  });
});
