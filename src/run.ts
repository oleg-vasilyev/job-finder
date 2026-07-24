import { collectAll } from "./features/sources/collect.ts";
import { enrichNew } from "./features/sources/enrich.ts";
import { scoreNew } from "./features/scoring/score.ts";
import { syncBoard } from "./features/board/board.ts";
import { makePackages } from "./features/application/package.ts";
import { sendTelegram } from "./integrations/telegram.ts";
import { config } from "./shared/config.ts";
import { boardUrl } from "./integrations/trello.ts";
import { createLogger } from "./shared/logger.ts";


// How many top-scoring jobs to spotlight in the Telegram digest.
const DIGEST_HOT_LIMIT = 6;

const log = createLogger("pipeline");

log.info("run started");

const newJobs = await collectAll();
await enrichNew();
const { scored, archived } = await scoreNew();
const boarded = await syncBoard();
const packaged = await makePackages();

if (packaged > 0) {
  log.info(`${packaged} packages prepared`);
}

if (boarded.length > 0) {
  const top = boarded
    .filter((j) => j.score >= config.thresholds.prepare)
    .slice(0, DIGEST_HOT_LIMIT)
    .map((j) => `• [${j.score}] ${j.title} — ${j.company} (${j.location || "?"})\n  ${j.summary}\n  ${j.url}`);

  const lines = [
    `Radar: +${newJobs} new jobs, ${scored} of interest on the board, ${archived} archived.`,
    ...(top.length > 0 ? ["", `Hot (score ≥ ${config.thresholds.prepare}):`, ...top] : []),
    "",
    `Board: ${boardUrl}`,
  ];

  await sendTelegram(lines.join("\n"));
  log.info("digest sent to telegram");
} else {
  log.info("nothing new for the board — no digest sent");
}
