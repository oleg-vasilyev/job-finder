import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { db } from "../../shared/db.ts";
import { config } from "../../shared/config.ts";
import { rootDir } from "../../shared/env.ts";
import { askClaude, parseJsonReply } from "../../integrations/claude.ts";
import { createLogger } from "../../shared/logger.ts";


const log = createLogger("score");

// How much of each description to send to the scorer — enough to judge the
// role without paying for the whole posting on every job.
const SCORING_DESC_CHARS = 2500;

interface ScoreResult {
  id: number;
  score: number;
  role_type: "ic" | "em";
  matched: string[];
  gaps: string[];
  red_flags: string[];
  summary: string;
}

const profileYaml = readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8");

export function buildPrompt(jobs: Array<Record<string, unknown>>): string {
  return `You are the scoring engine of an automated job-search assistant. Score each job against the candidate profile and return ONLY a JSON array — no markdown, no prose.

<candidate_profile>
${profileYaml}
</candidate_profile>

<jobs>
${JSON.stringify(jobs, null, 1)}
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

export async function scoreNew(): Promise<{ scored: number; archived: number }> {
  const rows = db
    .prepare(
      "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE status = 'new'"
    )
    .all() as Array<Record<string, unknown>>;

  return scoreJobs(rows);
}

export async function scoreOne(jobId: number): Promise<ScoreResult | null> {
  const row = db
    .prepare(
      "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE id = ?"
    )
    .get(jobId) as Record<string, unknown> | undefined;
  if (!row) {
    return null;
  }

  await scoreJobs([row]);

  const scored = db.prepare("SELECT score_json FROM jobs WHERE id = ?").get(jobId) as
    | { score_json: string }
    | undefined;
  return scored?.score_json ? (JSON.parse(scored.score_json) as ScoreResult) : null;
}

async function scoreJobs(
  rows: Array<Record<string, unknown>>
): Promise<{ scored: number; archived: number }> {
  const update = db.prepare(
    "UPDATE jobs SET score = ?, score_json = ?, status = ? WHERE id = ?"
  );

  let scored = 0;
  let archived = 0;
  for (let i = 0; i < rows.length; i += config.llm.scoreBatchSize) {
    const batch = rows.slice(i, i + config.llm.scoreBatchSize).map((r) => ({
      id: r.id,
      title: r.title,
      company: r.company,
      location: r.location,
      salary: r.salary,
      tags: r.tags,
      description: String(r.description ?? "").slice(0, SCORING_DESC_CHARS),
    }));

    try {
      const reply = askClaude(buildPrompt(batch));
      const results = parseJsonReply(reply) as ScoreResult[];
      for (const res of results) {
        if (typeof res.id !== "number" || typeof res.score !== "number") {
          continue;
        }

        const status = res.score >= config.thresholds.review ? "scored" : "archived";
        update.run(res.score, JSON.stringify(res), status, res.id);
        if (status === "scored") {
          scored++;
        } else {
          archived++;
        }
      }

      log.info(`batch ${i / config.llm.scoreBatchSize + 1} done (${results.length} jobs)`);
    } catch (e) {
      log.error(`batch at offset ${i} failed — ${(e as Error).message}`);
    }
  }

  log.info(`${scored} interesting (>=${config.thresholds.review}), ${archived} archived`);
  return { scored, archived };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await scoreNew();
}
