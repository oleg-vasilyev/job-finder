import { JobStatus } from "#shared/jobs/job-states.ts";


export type ScoreStatus = typeof JobStatus.Scored | typeof JobStatus.Archived;


export function routeScore(score: number, reviewThreshold: number): ScoreStatus {
  return score >= reviewThreshold ? JobStatus.Scored : JobStatus.Archived;
}
