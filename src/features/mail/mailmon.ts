import { pathToFileURL } from "node:url";
import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { loadEnv } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs, mail } from "#shared/repository/repository-instance.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { listIdByName, trello } from "#shared/trello/trello-client.ts";
import { cardMoveFor } from "#mail/domain/card-move.ts";
import { isLinkedInAlert } from "#mail/domain/linkedin-alert.ts";
import { ingestAlertJobs } from "#mail/io/alert-jobs.ts";
import { readUnseenMail, type InboxAuth } from "#mail/io/inbox.ts";
import { buildClassifierPrompt } from "#mail/render/classifier-prompt.ts";
import { mailNotice } from "#mail/render/mail-notice.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { MailVerdict } from "#mail/domain/mail-verdict.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const log = createLogger("mailmon");

const NOTHING = 0;

// Cap on active jobs offered to the classifier for matching.
const ACTIVE_JOBS_LIMIT = 60;

export async function checkMail(): Promise<void> {
  const auth = inboxAuth();
  if (!auth) {
    log.info("GMAIL_USER/GMAIL_APP_PASSWORD not set — skipping");

    return;
  }

  const mails = await readUnseenMail(auth);
  if (mails.length === NOTHING) {
    log.info("no new mail");

    return;
  }

  const alerts = mails.filter((item) => isLinkedInAlert(item.from));
  const regular = mails.filter((item) => !isLinkedInAlert(item.from));

  await readAlerts(alerts);

  if (regular.length === NOTHING) {
    log.info(`processed ${mails.length} mails (alerts only)`);

    return;
  }

  for (const verdict of classify(regular)) {
    await actOn(verdict, regular);
  }

  log.info(`processed ${mails.length} mails`);
}

// Gmail is optional: the bot runs without it, it just never hears back.
function inboxAuth(): InboxAuth | null {
  const env = loadEnv();
  const user = env["GMAIL_USER"];
  const pass = env["GMAIL_APP_PASSWORD"];

  return user && pass ? { user, pass } : null;
}

// An alert is a digest of postings, not a message about an application, so it
// is mined for links and marked done without ever reaching the classifier.
async function readAlerts(alerts: MailItem[]): Promise<void> {
  if (alerts.length === NOTHING) {
    return;
  }

  await ingestAlertJobs(alerts);
  for (const alert of alerts) {
    mail.markProcessed(alert.messageId);
  }
}

function classify(regular: MailItem[]): MailVerdict[] {
  const activeJobs = jobs.activeApplications(ACTIVE_JOBS_LIMIT);

  return parseJsonReply(askClaude(buildClassifierPrompt(regular, activeJobs))) as MailVerdict[];
}

// The message is marked processed before anything is attempted with it: a card
// move that fails must not make the same email arrive again tomorrow.
async function actOn(verdict: MailVerdict, regular: MailItem[]): Promise<void> {
  const mailItem = regular[verdict.index];
  if (!mailItem) {
    return;
  }

  mail.markProcessed(mailItem.messageId);

  const job = verdict.matched_job_id ? jobs.byId(verdict.matched_job_id) : undefined;

  try {
    await moveCard(verdict, job);
    await notify(verdict, mailItem);
  } catch (e) {
    log.error(`action for "${mailItem.subject}" failed — ${(e as Error).message}`);
  }
}

async function moveCard(verdict: MailVerdict, job: JobRecord | undefined): Promise<void> {
  const move = cardMoveFor(verdict.category);
  if (!move || !job?.trello_card_id) {
    return;
  }

  await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(move.column) });
  jobs.setStatus(job.id, move.status);
}

async function notify(verdict: MailVerdict, mailItem: MailItem): Promise<void> {
  const notice = mailNotice(verdict, mailItem);
  if (notice) {
    await sendTelegram(notice);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkMail();
}
