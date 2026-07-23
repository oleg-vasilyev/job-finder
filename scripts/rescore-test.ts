// Прогоняет отвергнутые вручную вакансии через обновлённый скорер БЕЗ записи в базу.
// node scripts/rescore-test.ts
import { db } from "../src/db.ts";
import { buildPrompt } from "../src/score.ts";
import { askClaude, parseJsonReply } from "../src/lib/llm.ts";

// id из ручного триажа: 6 принятых + отвергнутые (для контроля границы).
const accepted = new Set([95 /* но MEDvidi отклонён после подачи */]);
const ids = [
  106, 107, 108, 110, 246, 248, 90, 91, 98, 109, 162, 345, 503, 95,
];
const rows = db
  .prepare(
    `SELECT id, title, company, location, salary, tags, description FROM jobs WHERE id IN (${ids.join(",")})`
  )
  .all() as Array<Record<string, unknown>>;

const batch = rows.map((r) => ({ ...r, description: String(r.description ?? "").slice(0, 2500) }));
const results = parseJsonReply(askClaude(buildPrompt(batch))) as Array<Record<string, any>>;
results.sort((a, b) => b.score - a.score);
for (const r of results) {
  const row = rows.find((x) => x.id === r.id)!;
  const mark = r.score >= 60 ? "ПРОЙДЁТ" : "архив  ";
  console.log(`${mark} ${String(r.score).padStart(3)} | ${row.title} — ${row.company}`);
  console.log(`            ${r.summary}`);
  if (r.red_flags?.length) console.log(`            flags: ${r.red_flags.join("; ")}`);
}
