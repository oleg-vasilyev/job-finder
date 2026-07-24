import { pathToFileURL } from "node:url";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { db, insertJob } from "../../shared/db.ts";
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
  for (const mail of alerts) {
    const body = (mail.html ?? "") + " " + mail.text;
    for (const m of body.matchAll(/linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/g)) {
      ids.add(m[1]);
    }
  }

  let added = 0;
  for (const jobId of [...ids].slice(0, ALERT_JOB_LIMIT)) {
    const exists = db.prepare("SELECT 1 FROM jobs WHERE source_id = ? OR url LIKE ?").get(jobId, `%/jobs/view/${jobId}%`);
    if (exists) {
      continue;
    }

    try {
      const job = await fetchLinkedInJob(jobId);
      if (job && passesTitleFilter(job.title) && insertJob(job)) {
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
      const seen = db.prepare("SELECT 1 FROM mail_processed WHERE message_id = ?").get(messageId);
      if (seen) {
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

  const markProcessedEarly = db.prepare("INSERT OR IGNORE INTO mail_processed (message_id) VALUES (?)");
  const alerts = mails.filter((m) => isLinkedInAlert(m.from));
  const regular = mails.filter((m) => !isLinkedInAlert(m.from));
  if (alerts.length > 0) {
    await ingestAlertJobs(alerts);
    for (const a of alerts) {
      markProcessedEarly.run(a.messageId);
    }
  }

  if (regular.length === 0) {
    log.info(`processed ${mails.length} mails (alerts only)`);
    return;
  }

  const activeJobs = db
    .prepare(
      "SELECT id, title, company FROM jobs WHERE status IN ('applied', 'on_board', 'interview') ORDER BY id DESC LIMIT ?"
    )
    .all(ACTIVE_JOBS_LIMIT) as Array<Record<string, unknown>>;

  const verdicts = parseJsonReply(askClaude(buildPrompt(regular, activeJobs))) as MailVerdict[];
  const markProcessed = db.prepare("INSERT OR IGNORE INTO mail_processed (message_id) VALUES (?)");

  for (const v of verdicts) {
    const mail = regular[v.index];
    if (!mail) {
      continue;
    }

    markProcessed.run(mail.messageId);

    const job = v.matched_job_id
      ? (db.prepare("SELECT * FROM jobs WHERE id = ?").get(v.matched_job_id) as
          | Record<string, unknown>
          | undefined)
      : undefined;

    try {
      if (v.category === "interview") {
        if (job?.trello_card_id) {
          await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(COLUMNS.interview) });
          db.prepare("UPDATE jobs SET status = 'interview' WHERE id = ?").run(job.id);
        }

        await sendTelegram(
          `🎉 Looks like an interview invite!\n${v.company ?? mail.from}: ${mail.subject}\n${v.gist ?? ""}\nThe email is in Gmail — reply yourself.`
        );
      } else if (v.category === "rejection") {
        if (job?.trello_card_id) {
          await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(COLUMNS.rejected) });
          db.prepare("UPDATE jobs SET status = 'rejected' WHERE id = ?").run(job.id);
        }

        await sendTelegram(`Rejection: ${v.company ?? mail.from} — ${mail.subject}\n${v.gist ?? ""}`);
      } else if (v.category === "recruiter_outreach") {
        await sendTelegram(`Recruiter reaching out: ${mail.from}\n${mail.subject}\n${v.gist ?? ""}`);
      }
    } catch (e) {
      log.error(`action for "${mail.subject}" failed — ${(e as Error).message}`);
    }
  }

  log.info(`processed ${mails.length} mails`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkMail();
}
