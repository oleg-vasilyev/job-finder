import { pathToFileURL } from "node:url";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { jobs, mail } from "#shared/repository/repository-instance.ts";
import { loadEnv } from "#shared/config/env.ts";
import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { trello, listIdByName } from "#shared/trello/trello-client.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { fetchLinkedInJob } from "#shared/linkedin/linkedin-job-fetch.ts";
import { passesTitleFilter } from "#shared/title-filter/title-filter.ts";
import { config } from "#shared/config/config-instance.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { createLogger } from "#shared/logging/logger.ts";


const log = createLogger("mailmon");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// How far back to look for unseen mail, and how many to pull per run.
const MAIL_LOOKBACK_DAYS = 3;
const MAX_MAILS_PER_RUN = 25;

// IMAP connection budget: how many tries, how long to wait between them, and
// how patient to be with a silent socket.
const IMAP_ATTEMPTS = 2;
const IMAP_RETRY_DELAY_MS = 5000;
const IMAP_CONNECT_TIMEOUT_MS = 20000;
const IMAP_SOCKET_TIMEOUT_MS = 60000;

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
      if (job && passesTitleFilter(job.title, config.titleFilter) && jobs.insert(job)) {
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

// Gmail drops IMAP connections at will and the network is often not up yet when
// the bot starts at logon, so one retry covers the common case. Timeouts matter
// more than they look: this runs inside the Telegram poll loop, and a socket
// that hangs instead of failing would freeze the chat buttons with it.
async function withInbox<T>(
  auth: { user: string; pass: string },
  read: (client: ImapFlow) => Promise<T>
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= IMAP_ATTEMPTS; attempt++) {
    const client = new ImapFlow({
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      auth,
      logger: false,
      connectionTimeout: IMAP_CONNECT_TIMEOUT_MS,
      greetingTimeout: IMAP_CONNECT_TIMEOUT_MS,
      socketTimeout: IMAP_SOCKET_TIMEOUT_MS,
    });

    // ImapFlow is an EventEmitter, and an 'error' event with no listener is a
    // hard crash in Node — not a rejected promise a try/catch could see. A
    // dropped socket emits exactly that, so the listener has to exist before
    // any call is made on the client.
    client.on("error", (e: Error) => {
      log.warn(`imap connection error — ${e.message}`);
    });

    // Once the client exists it owns a socket, so it gets closed on every path
    // out of here — including a failed connect, which used to leak it and
    // eventually run into Gmail's limit on simultaneous connections.
    try {
      await client.connect();

      const lock = await client.getMailboxLock("INBOX");
      try {
        return await read(client);
      } finally {
        lock.release();
      }
    } catch (e) {
      lastError = e as Error;
      log.warn(`imap attempt ${attempt}/${IMAP_ATTEMPTS} failed — ${lastError.message}`);
    } finally {
      // logout() speaks IMAP, so it only makes sense on a live connection;
      // calling it on a dead one is what raised the unhandled 'error' event.
      if (client.usable) {
        await client.logout().catch(() => {});
      }

      client.close();
    }

    if (attempt < IMAP_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, IMAP_RETRY_DELAY_MS));
    }
  }

  throw lastError ?? new Error("imap failed");
}

export async function checkMail(): Promise<void> {
  const user = env["GMAIL_USER"];
  const pass = env["GMAIL_APP_PASSWORD"];
  if (!user || !pass) {
    log.info("GMAIL_USER/GMAIL_APP_PASSWORD not set — skipping");
    return;
  }

  const mails = await withInbox({ user, pass }, async (client) => {
    const collected: MailItem[] = [];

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

      collected.push({
        messageId,
        from: parsed.from?.text ?? "",
        subject: parsed.subject ?? "",
        text: (parsed.text ?? "").slice(0, MAIL_TEXT_CHARS),
        html: typeof parsed.html === "string" ? parsed.html.slice(0, MAIL_HTML_CHARS) : undefined,
      });
    }

    return collected;
  });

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
