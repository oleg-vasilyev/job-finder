import { COLUMNS } from "#shared/trello/board-columns.ts";
import type { MailCategory } from "#mail/domain/mail-verdict.ts";


export interface CardMove {
  column: string;
  status: string;
}

export function cardMoveFor(category: MailCategory): CardMove | null {
  switch (category) {
    case "interview":
      return { column: COLUMNS.interview, status: "interview" };

    case "rejection":
      return { column: COLUMNS.rejected, status: "rejected" };

    case "recruiter_outreach":
    case "job_alert":
    case "other":
      return null;
  }
}
