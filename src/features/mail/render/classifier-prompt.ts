import type { MailItem } from "#mail/domain/mail-item.ts";
import type { ActiveApplication } from "#shared/repository/repository-contract.ts";


// How much of each email the classifier prompt sees.
const CLASSIFIER_TEXT_CHARS = 1500;

export function buildClassifierPrompt(
  mails: MailItem[],
  activeJobs: ActiveApplication[]
): string {
  return `You classify incoming email for a job-search assistant. Return ONLY a JSON array.

The candidate is applying to jobs. Their active applications / tracked jobs:
${JSON.stringify(activeJobs, null, 1)}

Emails:
${JSON.stringify(
    mails.map((mail, index) => ({
      index,
      from: mail.from,
      subject: mail.subject,
      text: mail.text.slice(0, CLASSIFIER_TEXT_CHARS),
    })),
    null,
    1
  )}

Categories:
- "rejection" — a rejection of the candidate's application
- "interview" — an interview invite / next step / request for slots
- "recruiter_outreach" — a recruiter reaching out with an opportunity
- "job_alert" — an automated job digest (LinkedIn alerts etc.)
- "other" — everything else (newsletters, service mail, personal)

If an email relates to one of the active applications, set matched_job_id from the list. gist — one English sentence about what the email is.

Format: [{"index":0,"category":"...","company":"...","matched_job_id":123|null,"gist":"..."}]`;
}
