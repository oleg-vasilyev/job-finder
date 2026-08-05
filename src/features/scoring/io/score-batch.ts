import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { config } from "#shared/config/config-instance.ts";
import { requireProfileText } from "#shared/config/profile-file.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { isScoreResult } from "#scoring/domain/score-result.ts";
import { routeScore } from "#scoring/domain/score-routing.ts";
import { buildScoringPrompt } from "#scoring/render/scoring-prompt.ts";
import type { ScoreResult } from "#scoring/domain/score-result.ts";
import type { ScoreStatus } from "#scoring/domain/score-routing.ts";
import type { ScorableJob } from "#shared/repository/repository-contract.ts";


const log = createLogger("score");

export interface ScoreTally {
  scored: number;
  archived: number;
}

export function scoreJobs(rows: ScorableJob[]): ScoreTally {
  const profileText = requireProfileText();
  const batchSize = config.llm.scoreBatchSize;
  const total: ScoreTally = { scored: 0, archived: 0 };

  for (let offset = 0; offset < rows.length; offset += batchSize) {
    const batch = scoreBatch(rows.slice(offset, offset + batchSize), profileText, offset, batchSize);
    total.scored += batch.scored;
    total.archived += batch.archived;
  }

  log.info(`${total.scored} interesting (>=${config.thresholds.review}), ${total.archived} archived`);

  return total;
}

// One batch is one model call, and one failed call must not lose the batches
// already saved — hence the catch here rather than around the loop. The counts
// collected before a mid-batch failure are kept for the same reason.
function scoreBatch(
  rows: ScorableJob[],
  profileText: string,
  offset: number,
  batchSize: number
): ScoreTally {
  const tally: ScoreTally = { scored: 0, archived: 0 };

  try {
    const results = parseJsonReply(askClaude(buildScoringPrompt(profileText, rows))) as unknown[];
    for (const result of results) {
      if (isScoreResult(result)) {
        const status = saveScore(result);
        tally[status] += 1;
      }
    }

    log.info(`batch ${offset / batchSize + 1} done (${results.length} jobs)`);
  } catch (e) {
    log.error(`batch at offset ${offset} failed — ${(e as Error).message}`);
  }

  return tally;
}

function saveScore(result: ScoreResult): ScoreStatus {
  const status = routeScore(result.score, config.thresholds.review);
  jobs.saveScore(result.id, result.score, JSON.stringify(result), status);

  return status;
}
