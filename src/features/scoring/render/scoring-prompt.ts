import type { ScorableJob } from "#shared/repository/repository-contract.ts";


// How much of each description to send to the scorer — enough to judge the
// role without paying for the whole posting on every job.
const SCORING_DESC_CHARS = 2500;

interface ScoringJob {
  id: number;
  title: string;
  company: string;
  location: string;
  salary: string;
  tags: string;
  description: string;
}

const scoringBatch = (jobs: ScorableJob[]): ScoringJob[] =>
  jobs.map((job) => ({
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    salary: job.salary,
    tags: job.tags,
    description: job.description.slice(0, SCORING_DESC_CHARS),
  }));

export function buildScoringPrompt(profileText: string, jobs: ScorableJob[]): string {
  return `You are the scoring engine of an automated job-search assistant. Score each job against the candidate profile and return ONLY a JSON array — no markdown, no prose.

<candidate_profile>
${profileText}
</candidate_profile>

<jobs>
${JSON.stringify(scoringBatch(jobs), null, 1)}
</jobs>

CORE PRINCIPLE: if a job has even ONE hard dealbreaker, its score MUST be <= 35 and the dealbreaker goes in red_flags. The candidate physically cannot or will not apply to these. Never score a job 60 while noting in the summary that it is inaccessible — that is the worst failure mode, it pushes junk to the candidate. A dealbreaker outweighs any stack match.

Derive dealbreakers FROM THE PROFILE — do not assume a fixed stack or country. Read the relevant fields (targets.primary_stack, targets.off_stack, targets.home_country, targets.reachable, targets.hard_exclusions, targets.apply_languages, identity.languages, scoring_hints.*).

HARD DEALBREAKERS (any one → score <= 35):
1. Company located in a country the candidate refuses (scoring_hints.hard_stop / targets.hard_exclusions) → score 0.
2. A framework from targets.off_stack is required as the MAIN / must-have stack ("strong proficiency in X", "hands-on X required", "X Native"). A role where an off-stack framework is only a "plus" is NOT a dealbreaker. The candidate's own stack is targets.primary_stack.
3. Location: the role requires on-site or hybrid OUTSIDE the candidate's home_country, OR the location is outside home_country and the description does NOT explicitly state the role is remote and open to the candidate's location. It passes ONLY if: office in home_country, OR explicitly "remote" with no country/region lock (consistent with targets.reachable). Examples of dealbreakers: "London — in office", "Singapore", "Sydney", "Madrid" with no remote note.
4. Remote BUT residency/timezone-locked to a region the candidate is not in (targets.reachable): "must reside in US/LATAM/EU", "candidates must be based in <country>", "<X> timezone required", or citizenship / work authorization the candidate does not have.
5. The job description is written mainly in a language the candidate does not work in (targets.apply_languages / identity.languages) — this signals local hiring in that language. It is a DEALBREAKER only when the role is NOT explicitly remote-open. If the role is explicitly remote with no residency lock (e.g. "100% remote"/"100% remoto"), the foreign-language posting is only a red_flag, not a dealbreaker — the candidate may still apply. Working languages always pass.
6. Junk / spam: a bare title with no real description, meaningless text, placeholder posting.
7. A hard requirement for a language level above what the candidate has (identity.languages).
Also apply any extra rules listed in scoring_hints.dealbreakers.

SCALE for jobs WITHOUT dealbreakers:
- Target roles: targets.roles_primary carry full weight; targets.roles_secondary are secondary (set role_type "em"). Framework-agnostic frontend-lead roles fit.
- Bonuses (raise the score): everything in scoring_hints.bonus — office in the home city, primary stack in the requirements, the candidate's domain, player-coach role, pay at or above target.
- Below the candidate's seniority (junior/middle when they are senior) → max 50.
- No salary listed → do not penalise. Salary below floor → red_flag and lower the score.
- red_flag vs dealbreaker: a red_flag lowers the score but does NOT archive. A role that matches the primary stack, has an acceptable or genuinely remote location, and carries only soft red_flags (e.g. a foreign-language posting that is still remote-open) should land around 60-70 — leave it in the "worth a look" range so the candidate decides, do not push it below the surfacing line.

SPECIAL CASES:
- Empty/short description: if title/company/location reveal no dealbreaker, score cautiously (max 70) and note the description is incomplete. Do NOT assign a high score blindly.
- Location already visible in the title/company (e.g. "(Peru)", "Sofia City") → apply rules 3/4 even with a short description.

Return strictly a JSON array, one object per job:
[{"id": <int>, "score": <0-100>, "role_type": "ic"|"em", "matched": ["..."], "gaps": ["..."], "red_flags": ["..."], "summary": "one English sentence: what the role is and why this score"}]`;
}
