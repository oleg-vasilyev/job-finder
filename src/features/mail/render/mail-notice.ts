import { copy } from "#mail/copy.en.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { MailVerdict } from "#mail/domain/mail-verdict.ts";


// What the candidate is told about one email, or nothing at all — a digest and
// a newsletter are processed silently, because a notification per newsletter is
// how a person stops reading notifications.
export function mailNotice(verdict: MailVerdict, mailItem: MailItem): string | null {
  const gist = verdict.gist ?? copy.noGist;

  switch (verdict.category) {
    case "interview":
      return copy.interviewNotice(verdict.company ?? mailItem.from, mailItem.subject, gist);

    case "rejection":
      return copy.rejectionNotice(verdict.company ?? mailItem.from, mailItem.subject, gist);

    case "recruiter_outreach":
      return copy.outreachNotice(mailItem.from, mailItem.subject, gist);

    case "job_alert":
    case "other":
      return null;
  }
}
