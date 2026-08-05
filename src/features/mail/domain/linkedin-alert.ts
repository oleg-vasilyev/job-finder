import type { MailItem } from "#mail/domain/mail-item.ts";


const ALERT_SENDERS = /jobalerts-noreply@linkedin\.com|jobs-noreply@linkedin\.com/;


export function isLinkedInAlert(from: string): boolean {
  return ALERT_SENDERS.test(from);
}

export function alertJobIds(alerts: MailItem[]): string[] {
  const ids = new Set<string>();

  for (const alert of alerts) {
    const body = `${alert.html ?? ""} ${alert.text}`;
    for (const match of body.matchAll(/linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/g)) {
      const jobId = match[1];
      if (jobId) {
        ids.add(jobId);
      }
    }
  }

  return [...ids];
}
