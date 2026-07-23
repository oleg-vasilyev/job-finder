import { collectAll } from "./collect.ts";
import { enrichNew } from "./enrich.ts";
import { scoreNew } from "./score.ts";
import { syncBoard } from "./board.ts";
import { makePackages } from "./package.ts";
import { sendTelegram } from "./notify.ts";
import { config } from "./config.ts";
import { boardUrl } from "./lib/trello.ts";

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
    `Радар: +${newJobs} новых вакансий, ${scored} интересных на борде, ${archived} в архив.`,
    ...(top.length > 0 ? ["", `Горячие (score ≥ ${config.thresholds.prepare}):`, ...top] : []),
    "",
    `Борда: ${boardUrl}`,
  ];
  await sendTelegram(lines.join("\n"));
  console.log("digest sent to telegram");
} else {
  console.log("nothing new for the board — no digest sent");
}
