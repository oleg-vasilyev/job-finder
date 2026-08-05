import { COLUMNS } from "#shared/trello/board-columns.ts";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { MailCategory } from "#mail/domain/mail-states.ts";


export interface CardMove {
  column: string;
  status: JobStatus;
}

export function cardMoveFor(category: MailCategory): CardMove | null {
  switch (category) {
    case MailCategory.Interview:
      return { column: COLUMNS.interview, status: JobStatus.Interview };

    case MailCategory.Rejection:
      return { column: COLUMNS.rejected, status: JobStatus.Rejected };

    case MailCategory.RecruiterOutreach:
    case MailCategory.JobAlert:
    case MailCategory.Other:
      return null;
  }
}
