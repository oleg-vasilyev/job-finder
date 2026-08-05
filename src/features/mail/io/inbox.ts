import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { createLogger } from "#shared/logging/logger.ts";
import { mail } from "#shared/repository/repository-instance.ts";
import { sleep } from "#shared/timing/sleep.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";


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

const IMAP_PORT = 993;

// Per-message content caps kept from the parsed email.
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

// Gmail drops IMAP connections at will and the network is often not up yet when
// the bot starts at logon, so one retry covers the common case. Timeouts matter
// more than they look: this runs inside the Telegram poll loop, and a socket
// that hangs instead of failing would freeze the chat buttons with it.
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
      await sleep(IMAP_RETRY_DELAY_MS);
    }
  }

  throw lastError ?? new Error("imap failed");
}

async function collectUnseen(client: ImapFlow): Promise<MailItem[]> {
  const since = new Date(Date.now() - MAIL_LOOKBACK_DAYS * MS_PER_DAY);
  const uids = await client.search({ seen: false, since });
  const collected: MailItem[] = [];

  for (const uid of (uids || []).slice(-MAX_MAILS_PER_RUN)) {
    const item = await readOne(client, uid);
    if (item) {
      collected.push(item);
    }
  }

  return collected;
}

async function readOne(client: ImapFlow, uid: number): Promise<MailItem | null> {
  const message = await client.fetchOne(uid, { source: true });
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
