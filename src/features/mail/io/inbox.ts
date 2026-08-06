import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { createLogger } from "#shared/logging/logger.ts";
import { mail } from "#shared/repository/repository-instance.ts";
import { sleep } from "#shared/timing/sleep.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";


const log = createLogger("mailmon");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const MAIL_LOOKBACK_DAYS = 3;
const MAX_MAILS_PER_RUN = 25;

const IMAP_ATTEMPTS = 2;
const IMAP_RETRY_DELAY_MS = 5000;
const IMAP_CONNECT_TIMEOUT_MS = 20000;
const IMAP_SOCKET_TIMEOUT_MS = 60000;

const IMAP_PORT = 993;

const MAIL_TEXT_CHARS = 3000;
const MAIL_HTML_CHARS = 200000;

const FIRST_ATTEMPT = 1;

export interface InboxAuth {
  user: string;
  pass: string;
}

export async function readUnseenMail(auth: InboxAuth): Promise<MailItem[]> {
  return withInbox(auth, collectUnseen);
}

async function withInbox<T>(
  auth: InboxAuth,
  read: (client: ImapFlow) => Promise<T>
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = FIRST_ATTEMPT; attempt <= IMAP_ATTEMPTS; attempt++) {
    const client = new ImapFlow({
      host: "imap.gmail.com",
      port: IMAP_PORT,
      secure: true,
      auth,
      logger: false,
      connectionTimeout: IMAP_CONNECT_TIMEOUT_MS,
      greetingTimeout: IMAP_CONNECT_TIMEOUT_MS,
      socketTimeout: IMAP_SOCKET_TIMEOUT_MS,
    });

    client.on("error", (e: Error) => {
      log.warn(`imap connection error — ${e.message}`);
    });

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
      if (client.usable) {
        await client.logout().catch(() => {});
      }

      client.close();
    }

    if (attempt < IMAP_ATTEMPTS) {
      await sleep(IMAP_RETRY_DELAY_MS);
    }
  }

  throw lastError ?? new Error("imap failed");
}

async function collectUnseen(client: ImapFlow): Promise<MailItem[]> {
  const since = new Date(Date.now() - MAIL_LOOKBACK_DAYS * MS_PER_DAY);
  const uids = await client.search({ seen: false, since }, { uid: true });
  const collected: MailItem[] = [];

  for (const uid of [...(uids || [])].reverse()) {
    if (collected.length >= MAX_MAILS_PER_RUN) {
      break;
    }

    const item = await readOne(client, uid);
    if (item) {
      collected.push(item);
    }
  }

  return collected.reverse();
}

async function readOne(client: ImapFlow, uid: number): Promise<MailItem | null> {
  const message = await client.fetchOne(uid, { source: true }, { uid: true });
  if (!message || !message.source) {
    return null;
  }

  const parsed = await simpleParser(message.source);
  const messageId = parsed.messageId ?? `uid-${uid}`;
  if (mail.wasProcessed(messageId)) {
    return null;
  }

  return {
    messageId,
    from: parsed.from?.text ?? "",
    subject: parsed.subject ?? "",
    text: (parsed.text ?? "").slice(0, MAIL_TEXT_CHARS),
    html: typeof parsed.html === "string" ? parsed.html.slice(0, MAIL_HTML_CHARS) : undefined,
  };
}
