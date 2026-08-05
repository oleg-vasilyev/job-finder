import type { MailItem } from "#mail/domain/mail-item.ts";


const ALERT_SENDERS = /jobalerts-noreply@linkedin\.com|jobs-noreply@linkedin\.com/;

// A digest of postings rather than a message about an application. It is never
// classified: reading the links out of it is cheaper and surer than asking.
export function isLinkedInAlert(from: string): boolean {
  return ALERT_SENDERS.test(from);
}

// LinkedIn writes the same posting into a digest as several links — tracking
// wrappers, `/comm/` variants, the text part repeating the HTML — so the ids
// are collected into a set and come back in the order first seen.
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
