export type MailCategory =
  | "rejection"
  | "interview"
  | "recruiter_outreach"
  | "job_alert"
  | "other";

// What the classifier says about one email. `index` points back into the batch
// it was given, which is the only link between a verdict and its message.
export interface MailVerdict {
  index: number;
  category: MailCategory;
  company?: string;
  matched_job_id?: number | null;
  gist?: string;
}
