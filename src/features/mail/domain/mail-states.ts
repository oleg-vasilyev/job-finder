export const MailCategory = {
  Rejection: "rejection",
  Interview: "interview",
  RecruiterOutreach: "recruiter_outreach",
  JobAlert: "job_alert",
  Other: "other",
} as const;

export type MailCategory = (typeof MailCategory)[keyof typeof MailCategory];
