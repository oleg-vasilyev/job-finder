const REPEAT_AFTER_MS = 6 * 60 * 60 * 1000;

const OUTAGE_AFTER_MS = 45 * 60 * 1000;

const MS_PER_MINUTE = 60 * 1000;

const TRANSIENT =
  /fetch failed|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|socket|timeout|aborted|Connection not available|502|503|504/i;


export function isTransient(error: Error): boolean {
  return TRANSIENT.test(error.message);
}

export function isRepeat(lastSentAt: number | undefined, now: number): boolean {
  return lastSentAt !== undefined && now - lastSentAt < REPEAT_AFTER_MS;
}

export function isOutage(failingSince: number, now: number): boolean {
  return now - failingSince >= OUTAGE_AFTER_MS;
}

export function outageMinutes(failingSince: number, now: number): number {
  return Math.round((now - failingSince) / MS_PER_MINUTE);
}
