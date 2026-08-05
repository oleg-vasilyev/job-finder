import { pathToFileURL } from "node:url";
import { jobs } from "#shared/repository/repository-instance.ts";
import { scoreJobs, type ScoreTally } from "#scoring/io/score-batch.ts";
import type { ScoreResult } from "#scoring/domain/score-result.ts";


export async function scoreNew(): Promise<ScoreTally> {
  return scoreJobs(jobs.unscored());
}

// The bot scores a single job the same way a batch is scored, then reads the
// stored verdict back — so what it shows the user is what was written, not a
// second copy of the model's reply.
export async function scoreOne(jobId: number): Promise<ScoreResult | null> {
  const row = jobs.scorableById(jobId);
  if (!row) {
    return null;
  }

  scoreJobs([row]);

  const scoreJson = jobs.scoreJson(jobId);

  return scoreJson ? (JSON.parse(scoreJson) as ScoreResult) : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await scoreNew();
}
