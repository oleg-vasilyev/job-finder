// Don't repeat the same alert more often than this, however many times the
// underlying check fails.
const REPEAT_AFTER_MS = 6 * 60 * 60 * 1000;

// A network blip is not worth a message. Only tell the user once something has
// been failing this long — by then it is an outage, not a hiccup.
const OUTAGE_AFTER_MS = 45 * 60 * 1000;

const MS_PER_MINUTE = 60 * 1000;

// Errors that mean "the network is unhappy" rather than "something is wrong
// with your setup". Everything else is assumed to need attention.
const TRANSIENT =
  /fetch failed|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|socket|timeout|aborted|Connection not available|502|503|504/i;

export function isTransient(error: Error): boolean {
  return TRANSIENT.test(error.message);
}

// An alert that has never gone out is always worth sending; one that has is
// worth repeating only after the window.
export function isRepeat(lastSentAt: number | undefined, now: number): boolean {
  return lastSentAt !== undefined && now - lastSentAt < REPEAT_AFTER_MS;
}

export function isOutage(failingSince: number, now: number): boolean {
  return now - failingSince >= OUTAGE_AFTER_MS;
}

export function outageMinutes(failingSince: number, now: number): number {
  return Math.round((now - failingSince) / MS_PER_MINUTE);
}
