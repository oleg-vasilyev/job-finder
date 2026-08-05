import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { createLogger } from "#shared/logging/logger.ts";


const log = createLogger("alert");

// Don't repeat the same alert more often than this, however many times the
// underlying check fails.
const REPEAT_AFTER_MS = 6 * 60 * 60 * 1000;

// A network blip is not worth a message. Only tell the user once something has
// been failing this long — by then it is an outage, not a hiccup.
const OUTAGE_AFTER_MS = 45 * 60 * 1000;

// Errors that mean "the network is unhappy" rather than "something is wrong
// with your setup". Everything else is assumed to need attention.
const TRANSIENT = /fetch failed|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|socket|timeout|aborted|Connection not available|502|503|504/i;

export function isTransient(error: Error): boolean {
  return TRANSIENT.test(error.message);
}

const lastSentAt = new Map<string, number>();

// Send at most one message per key per REPEAT_AFTER_MS. Never throws: an alert
// failing to send must not take down the loop it is reporting on.
export async function alert(key: string, text: string, now = Date.now()): Promise<void> {
  const previous = lastSentAt.get(key);
  if (previous !== undefined && now - previous < REPEAT_AFTER_MS) {
    return;
  }

  lastSentAt.set(key, now);
  try {
    await sendTelegram(text);
    log.warn(`alerted: ${key}`);
  } catch (e) {
    log.error(`could not deliver alert ${key} — ${(e as Error).message}`);
  }
}

const failingSince = new Map<string, number>();

export function noteSuccess(name: string): void {
  failingSince.delete(name);
  lastSentAt.delete(`check:${name}`);
}

// Decide whether a failed check is worth interrupting the user for: a setup
// problem is, a network outage is only once it has lasted.
export async function noteFailure(name: string, error: Error, now = Date.now()): Promise<void> {
  if (!isTransient(error)) {
    await alert(`check:${name}`, `${name} is failing:\n${error.message}\n\nThis one needs you — the bot can't fix it by retrying.`, now);
    return;
  }

  const since = failingSince.get(name) ?? now;
  failingSince.set(name, since);

  if (now - since >= OUTAGE_AFTER_MS) {
    const minutes = Math.round((now - since) / 60000);
    await alert(`check:${name}`, `${name} has been failing for ${minutes} min:\n${error.message}\n\nProbably the network. Nothing to do if it comes back on its own.`, now);
  }
}
