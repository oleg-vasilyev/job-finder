import { pathToFileURL } from "node:url";
import { jobs } from "#shared/repository/repository-instance.ts";
import { scoreJobs, type ScoreTally } from "#scoring/io/score-batch.ts";
import { toScoreResult } from "#scoring/domain/score-result.ts";
import type { ScoreResult } from "#scoring/domain/score-result.ts";


const NOTHING = 0;


export async function scoreNew(): Promise<ScoreTally> {
  return scoreJobs(jobs.unscored());
}

export async function scoreOne(jobId: number): Promise<ScoreResult | null> {
  const row = jobs.scorableById(jobId);
  if (!row) {
    return null;
  }

  const tally = scoreJobs([row]);
  if (tally.scored === NOTHING && tally.archived === NOTHING) {
    return null;
  }

  const scoreJson = jobs.scoreJson(jobId);

  return scoreJson ? toScoreResult(JSON.parse(scoreJson)) : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await scoreNew();
}
