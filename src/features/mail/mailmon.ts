import { pathToFileURL } from "node:url";
import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { loadEnv } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs, mail } from "#shared/repository/repository-instance.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { listIdByName } from "#shared/trello/board-lists.ts";
import { cardMoveFor } from "#mail/domain/card-move.ts";
import { isLinkedInAlert } from "#mail/domain/linkedin-alert.ts";
import { toMailVerdicts, type MailVerdict } from "#mail/domain/mail-verdict.ts";
import { ingestAlertJobs } from "#mail/io/alert-jobs.ts";
import { readUnseenMail, type InboxAuth } from "#mail/io/inbox.ts";
import { buildClassifierPrompt } from "#mail/render/classifier-prompt.ts";
import { mailNotice } from "#mail/render/mail-notice.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const log = createLogger("mailmon");

const NOTHING = 0;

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

  await actOnAll(classify(regular), regular);

  log.info(`processed ${mails.length} mails`);
}

async function actOnAll(verdicts: MailVerdict[], regular: MailItem[]): Promise<void> {
  const spokenFor = new Set<number>();

  for (const verdict of verdicts) {
    await actOn(verdict, regular);
    spokenFor.add(verdict.index);
  }

  for (const [index, item] of regular.entries()) {
    if (!spokenFor.has(index)) {
      log.warn(`classifier said nothing about "${item.subject}" — treating it as read`);
      mail.markProcessed(item.messageId);
    }
  }
}

function inboxAuth(): InboxAuth | null {
  const env = loadEnv();
  const user = env["GMAIL_USER"];
  const pass = env["GMAIL_APP_PASSWORD"];

  return user && pass ? { user, pass } : null;
}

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

  return toMailVerdicts(parseJsonReply(askClaude(buildClassifierPrompt(regular, activeJobs))), {
    mails: regular.length,
    offered: new Set(activeJobs.map((job) => job.id)),
  });
}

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
