export type MailCategory =
  | "rejection"
  | "interview"
  | "recruiter_outreach"
  | "job_alert"
  | "other";

export interface MailVerdict {
  index: number;
  category: MailCategory;
  company?: string;
  matched_job_id?: number | null;
  gist?: string;
}
