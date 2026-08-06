import { treatAsData } from "#shared/prompting/untrusted-content.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const PACKAGE_DESC_CHARS = 6000;

export function buildPackagePrompt(profileText: string, job: JobRecord): string {
  return `You prepare a job-application package for a candidate. Return ONLY a JSON object, no markdown.

IRON RULE: use only facts from the profile. Never invent anything — not technologies, not numbers, not responsibilities. You may rephrase, re-emphasise, reorder, and omit what is irrelevant.

<candidate_profile>
${profileText}
</candidate_profile>

<job>
${JSON.stringify(
    {
      title: job.title,
      company: job.company,
      location: job.location,
      description: job.description.slice(0, PACKAGE_DESC_CHARS),
      score_analysis: job.score_json,
    },
    null,
    1
  )}
</job>

${treatAsData("job")}

Task:
1. Choose positioning by role type: individual contributor (use profile.positioning.ic) or engineering manager (profile.positioning.eng_manager).
2. CV: headline, summary (3-4 lines tuned to the job), skills (profile skill groups, reordered to the requirements; irrelevant groups may be dropped), experience (ALL jobs from the profile; rephrase bullets to emphasise what is relevant to this role; keep company/title/period as in the profile).
   - ALL CV text strictly in the target 'language'. Translate any non-English wording from the profile (periods like "2022 — Present"; "with honours"; place names in Latin script).
   - Do NOT mention the target company anywhere in the CV — the company tie lives only in the cover letter. Tune the summary to the role requirements, without naming the employer.
3. cover_letter: 120-180 words, specific to THIS company and role, no filler or clichés, confident but not pompous. In the job's language (usually en).
4. form_answers: answers to common form questions (why_us, salary_expectation, notice_period, work_authorization, location) — use profile.form_defaults; include any [DRAFT]-marked fields as-is, keeping the marker.
5. language: "en" or the job's language.

Format:
{"language":"en","headline":"...","summary":"...","skills":{"core":[...],"architecture":[...],"testing":[...],"management":[...]},"experience":[{"company":"...","title":"...","period":"...","bullets":["..."],"stack":"..."}],"cover_letter":"...","form_answers":{"why_us":"...","salary_expectation":"...","notice_period":"...","work_authorization":"...","location":"..."}}`;
}
