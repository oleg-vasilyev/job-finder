import { pathToFileURL } from "node:url";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { jobs, mail } from "../../shared/repository/index.ts";
import { loadEnv } from "../../shared/env.ts";
import { askClaude, parseJsonReply } from "../../integrations/claude.ts";
import { trello, listIdByName } from "../../integrations/trello.ts";
import { COLUMNS } from "../../shared/columns.ts";
import { fetchLinkedInJob } from "../ingest/linkedin-job.ts";
import { config } from "../../shared/config.ts";
import { sendTelegram } from "../../integrations/telegram.ts";
import { createLogger } from "../../shared/logger.ts";


const log = createLogger("mailmon");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// How far back to look for unseen mail, and how many to pull per run.
const MAIL_LOOKBACK_DAYS = 3;
const MAX_MAILS_PER_RUN = 25;

// Per-message content caps kept from the parsed email.
const MAIL_TEXT_CHARS = 3000;
const MAIL_HTML_CHARS = 200000;

// How much of each email the classifier prompt sees.
const CLASSIFIER_TEXT_CHARS = 1500;

// Cap on active jobs offered to the classifier for matching.
const ACTIVE_JOBS_LIMIT = 60;

// From a LinkedIn alert digest, how many job links to ingest per run.
const ALERT_JOB_LIMIT = 12;

// Polite throttle between LinkedIn fetches (base delay + random jitter).
const ALERT_THROTTLE_MIN_MS = 3000;
const ALERT_THROTTLE_JITTER_MS = 2000;

const env = loadEnv();

interface MailItem {
  messageId: string;
  from: string;
  subject: string;
  text: string;
  html?: string;
}

const isLinkedInAlert = (from: string) =>
  /jobalerts-noreply@linkedin\.com|jobs-noreply@linkedin\.com/.test(from);

function passesTitleFilter(title: string): boolean {
  if (config.titleFilter.exclude.some((re) => re.test(title))) {
    return false;
  }

  return config.titleFilter.include.some((re) => re.test(title));
}

async function ingestAlertJobs(alerts: MailItem[]): Promise<number> {
  const ids = new Set<string>();
  for (const mailItem of alerts) {
    const body = (mailItem.html ?? "") + " " + mailItem.text;
    for (const match of body.matchAll(/linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/g)) {
      const linkedInJobId = match[1];
      if (linkedInJobId) {
        ids.add(linkedInJobId);
      }
    }
  }

  let added = 0;
  for (const jobId of [...ids].slice(0, ALERT_JOB_LIMIT)) {
    if (jobs.existsFromLinkedIn(jobId)) {
      continue;
    }

    try {
      const job = await fetchLinkedInJob(jobId);
      if (job && passesTitleFilter(job.title) && jobs.insert(job)) {
        added++;
      }
    } catch (e) {
      log.warn(`alert job ${jobId} fetch failed: ${(e as Error).message}`);
    }

    await new Promise((r) => setTimeout(r, ALERT_THROTTLE_MIN_MS + Math.random() * ALERT_THROTTLE_JITTER_MS));
  }

  if (added > 0) {
    log.info(`+${added} jobs from linkedin alerts`);
  }

  return added;
}

interface MailVerdict {
  index: number;
  category: "rejection" | "interview" | "recruiter_outreach" | "job_alert" | "other";
  company?: string;
  matched_job_id?: number | null;
  gist?: string;
}

function buildPrompt(mails: MailItem[], activeJobs: Array<Record<string, unknown>>): string {
  return `You classify incoming email for a job-search assistant. Return ONLY a JSON array.

The candidate is applying to jobs. Their active applications / tracked jobs:
${JSON.stringify(activeJobs, null, 1)}

Emails:
${JSON.stringify(
    mails.map((m, i) => ({ index: i, from: m.from, subject: m.subject, text: m.text.slice(0, CLASSIFIER_TEXT_CHARS) })),
    null,
    1
  )}

Categories:
- "rejection" — a rejection of the candidate's application
- "interview" — an interview invite / next step / request for slots
- "recruiter_outreach" — a recruiter reaching out with an opportunity
- "job_alert" — an automated job digest (LinkedIn alerts etc.)
- "other" — everything else (newsletters, service mail, personal)

If an email relates to one of the active applications, set matched_job_id from the list. gist — one English sentence about what the email is.

Format: [{"index":0,"category":"...","company":"...","matched_job_id":123|null,"gist":"..."}]`;
}

export async function checkMail(): Promise<void> {
  if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) {
    log.info("GMAIL_USER/GMAIL_APP_PASSWORD not set — skipping");
    return;
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    logger: false,
  });
  await client.connect();

  const lock = await client.getMailboxLock("INBOX");
  const mails: MailItem[] = [];
  try {
    const since = new Date(Date.now() - MAIL_LOOKBACK_DAYS * MS_PER_DAY);
    const uids = await client.search({ seen: false, since });
    const recent = (uids || []).slice(-MAX_MAILS_PER_RUN);
    for (const uid of recent) {
      const msg = await client.fetchOne(uid, { source: true });
      if (!msg || !msg.source) {
        continue;
      }

      const parsed = await simpleParser(msg.source);
      const messageId = parsed.messageId ?? `uid-${uid}`;
      if (mail.wasProcessed(messageId)) {
        continue;
      }

      mails.push({
        messageId,
        from: parsed.from?.text ?? "",
        subject: parsed.subject ?? "",
        text: (parsed.text ?? "").slice(0, MAIL_TEXT_CHARS),
        html: typeof parsed.html === "string" ? parsed.html.slice(0, MAIL_HTML_CHARS) : undefined,
      });
    }
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }

  if (mails.length === 0) {
    log.info("no new mail");
    return;
  }

  const alerts = mails.filter((m) => isLinkedInAlert(m.from));
  const regular = mails.filter((m) => !isLinkedInAlert(m.from));
  if (alerts.length > 0) {
    await ingestAlertJobs(alerts);
    for (const alert of alerts) {
      mail.markProcessed(alert.messageId);
    }
  }

  if (regular.length === 0) {
    log.info(`processed ${mails.length} mails (alerts only)`);
    return;
  }

  const activeJobs = jobs.activeApplications(ACTIVE_JOBS_LIMIT);
  const verdicts = parseJsonReply(askClaude(buildPrompt(regular, activeJobs))) as MailVerdict[];

  for (const verdict of verdicts) {
    const mailItem = regular[verdict.index];
    if (!mailItem) {
      continue;
    }

    mail.markProcessed(mailItem.messageId);

    const job = verdict.matched_job_id ? jobs.byId(verdict.matched_job_id) : undefined;

    try {
      if (verdict.category === "interview") {
        if (job?.trello_card_id) {
          await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(COLUMNS.interview) });
          jobs.setStatus(job.id, "interview");
        }

        await sendTelegram(
          `🎉 Looks like an interview invite!\n${verdict.company ?? mailItem.from}: ${mailItem.subject}\n${verdict.gist ?? ""}\nThe email is in Gmail — reply yourself.`
        );
      } else if (verdict.category === "rejection") {
        if (job?.trello_card_id) {
          await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(COLUMNS.rejected) });
          jobs.setStatus(job.id, "rejected");
        }

        await sendTelegram(`Rejection: ${verdict.company ?? mailItem.from} — ${mailItem.subject}\n${verdict.gist ?? ""}`);
      } else if (verdict.category === "recruiter_outreach") {
        await sendTelegram(`Recruiter reaching out: ${mailItem.from}\n${mailItem.subject}\n${verdict.gist ?? ""}`);
      }
    } catch (e) {
      log.error(`action for "${mailItem.subject}" failed — ${(e as Error).message}`);
    }
  }

  log.info(`processed ${mails.length} mails`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkMail();
}
