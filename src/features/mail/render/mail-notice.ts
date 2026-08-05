import { copy } from "#mail/copy.en.ts";
import { MailCategory } from "#mail/domain/mail-states.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { MailVerdict } from "#mail/domain/mail-verdict.ts";


export function mailNotice(verdict: MailVerdict, mailItem: MailItem): string | null {
  const gist = verdict.gist ?? copy.noGist;

  switch (verdict.category) {
    case MailCategory.Interview:
      return copy.interviewNotice(verdict.company ?? mailItem.from, mailItem.subject, gist);

    case MailCategory.Rejection:
      return copy.rejectionNotice(verdict.company ?? mailItem.from, mailItem.subject, gist);

    case MailCategory.RecruiterOutreach:
      return copy.outreachNotice(mailItem.from, mailItem.subject, gist);

    case MailCategory.JobAlert:
    case MailCategory.Other:
      return null;
  }
}
