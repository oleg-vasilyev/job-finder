import { RoleType } from "#shared/jobs/job-states.ts";


const WORST_SCORE = 0;
const BEST_SCORE = 100;

export interface ScoreResult {
  id: number;
  score: number;
  role_type: RoleType;
  matched: string[];
  gaps: string[];
  red_flags: string[];
  summary: string;
}


export function isScoreResult(value: unknown): value is ScoreResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const fields = value as Record<string, unknown>;

  return typeof fields["id"] === "number" && typeof fields["score"] === "number";
}

export function boundedScore(score: number): number {
  return Math.min(Math.max(Math.round(score), WORST_SCORE), BEST_SCORE);
}
