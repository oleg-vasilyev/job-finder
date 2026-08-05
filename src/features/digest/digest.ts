import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { boardUrl } from "#shared/trello/trello-client.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";


const log = createLogger("digest");

// How many top-scoring jobs to spotlight in the digest.
const HOT_LIMIT = 6;

// What one radar pass produced.
export interface RunSummary {
  newJobs: number;
  scored: number;
  archived: number;
  packaged: number;
  boarded: BoardedJob[];
}

function formatJob(job: BoardedJob): string {
  return `• [${job.score}] ${job.title} — ${job.company} (${job.location || "?"})\n  ${job.summary}\n  ${job.url}`;
}

function buildDigest(summary: RunSummary): string {
  const hot = summary.boarded
    .filter((job) => job.score >= config.thresholds.prepare)
    .slice(0, HOT_LIMIT)
    .map(formatJob);

  const lines = [
    `Radar: +${summary.newJobs} new jobs, ${summary.scored} of interest on the board, ${summary.archived} archived.`,
    ...(hot.length > 0 ? ["", `Hot (score ≥ ${config.thresholds.prepare}):`, ...hot] : []),
    "",
    `Board: ${boardUrl}`,
  ];

  return lines.join("\n");
}

// Report one radar pass to Telegram. Nothing new on the board → nothing to send.
export async function sendRunDigest(summary: RunSummary): Promise<void> {
  if (summary.packaged > 0) {
    log.info(`${summary.packaged} packages prepared`);
  }

  if (summary.boarded.length === 0) {
    log.info("nothing new for the board — no digest sent");
    return;
  }

  await sendTelegram(buildDigest(summary));
  log.info("digest sent to telegram");
}
