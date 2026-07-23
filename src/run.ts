import { collectAll } from "./features/sources/collect.ts";
import { enrichNew } from "./features/sources/enrich.ts";
import { scoreNew } from "./features/scoring/score.ts";
import { syncBoard } from "./features/board/board.ts";
import { makePackages } from "./features/application/package.ts";
import { sendTelegram } from "./integrations/telegram.ts";
import { config } from "./shared/config.ts";
import { boardUrl } from "./integrations/trello.ts";

const startedAt = new Date();
console.log(`pipeline run ${startedAt.toISOString()}`);

const newJobs = await collectAll();
await enrichNew();
const { scored, archived } = await scoreNew();
const boarded = await syncBoard();
const packaged = await makePackages();
if (packaged > 0) console.log(`packages: ${packaged} prepared`);

if (boarded.length > 0) {
  const top = boarded
    .filter((j) => j.score >= config.thresholds.prepare)
    .slice(0, 6)
    .map((j) => `• [${j.score}] ${j.title} — ${j.company} (${j.location || "?"})\n  ${j.summary}\n  ${j.url}`);
  const lines = [
    `Radar: +${newJobs} new jobs, ${scored} of interest on the board, ${archived} archived.`,
    ...(top.length > 0 ? ["", `Hot (score ≥ ${config.thresholds.prepare}):`, ...top] : []),
    "",
    `Board: ${boardUrl}`,
  ];
  await sendTelegram(lines.join("\n"));
  console.log("digest sent to telegram");
} else {
  console.log("nothing new for the board — no digest sent");
}
