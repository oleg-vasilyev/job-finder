import { treatAsData } from "#shared/prompting/untrusted-content.ts";
import type { FormField } from "#application/domain/form-fields.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export function buildFormAnswersPrompt(
  profileText: string,
  job: JobRecord,
  fields: FormField[]
): string {
  return `You are filling a job-application form for a candidate. For EACH form field, produce the answer the candidate should give, using ONLY facts from the profile. Return ONLY a JSON array.

IRON RULE: never invent facts. If a field cannot be answered from the profile, set "answer" to "" and explain in "note" (e.g. "candidate must decide"). For select fields, the answer MUST be one of the given options (or "" if none fit).

<candidate_profile>
${profileText}
</candidate_profile>

<job>
${JSON.stringify({ title: job.title, company: job.company, location: job.location }, null, 1)}
</job>

<form_fields>
${JSON.stringify(fields, null, 1)}
</form_fields>

${treatAsData("job", "form_fields")}

Return one object per field: [{"label":"...","answer":"...","note":""}]`;
}
