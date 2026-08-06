import { RoleType } from "#shared/jobs/job-states.ts";
import { asNumeric, asRecord, asStrings, asWritten } from "#shared/parsing/parsed-values.ts";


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


export function boundedScore(score: number): number {
  return Math.min(Math.max(Math.round(score), WORST_SCORE), BEST_SCORE);
}

const asRoleType = (value: unknown): RoleType =>
  Object.values(RoleType).find((role) => role === value) ?? RoleType.Contributor;

export function toScoreResult(value: unknown): ScoreResult | null {
  const fields = asRecord(value);
  const id = asNumeric(fields["id"]);
  const score = asNumeric(fields["score"]);

  if (id === undefined || score === undefined) {
    return null;
  }

  return {
    id,
    score: boundedScore(score),
    role_type: asRoleType(fields["role_type"]),
    matched: asStrings(fields["matched"]),
    gaps: asStrings(fields["gaps"]),
    red_flags: asStrings(fields["red_flags"]),
    summary: asWritten(fields["summary"]),
  };
}
