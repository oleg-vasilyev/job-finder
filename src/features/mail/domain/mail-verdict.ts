import type { MailCategory } from "#mail/domain/mail-states.ts";


export interface MailVerdict {
  index: number;
  category: MailCategory;
  company?: string;
  matched_job_id?: number | null;
  gist?: string;
}
