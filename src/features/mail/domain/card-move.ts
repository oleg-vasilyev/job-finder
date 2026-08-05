import { COLUMNS } from "#shared/trello/board-columns.ts";
import type { MailCategory } from "#mail/domain/mail-verdict.ts";


export interface CardMove {
  column: string;
  status: string;
}

// Where an email moves the application it is about. A recruiter reaching out is
// not about an application at all, and a digest is not about a person — those
// two are told about but move nothing.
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
