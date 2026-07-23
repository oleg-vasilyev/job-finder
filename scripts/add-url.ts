// Ручное добавление вакансии по ссылке из консоли (то же, что команда add в боте):
// node scripts/add-url.ts <url>
import { db, insertJob } from "../src/db.ts";
import { fetchJobByUrl } from "../src/lib/fetch-job.ts";
import { scoreOne } from "../src/score.ts";
import { syncBoard } from "../src/board.ts";
import { makePackage } from "../src/package.ts";

const url = process.argv[2];
if (!url) throw new Error("usage: node scripts/add-url.ts <url>");

const job = await fetchJobByUrl(url);
console.log(`fetched: ${job.title} — ${job.company} (${job.location || "?"}) [${job.source}]`);
console.log(`description: ${String(job.description ?? "").length} chars`);
if (!insertJob(job)) throw new Error("дубль — вакансия уже в базе");

const row = db.prepare("SELECT id FROM jobs WHERE url = ? ORDER BY id DESC LIMIT 1").get(job.url) as {
  id: number;
};
const verdict = await scoreOne(row.id);
console.log(`score: ${verdict?.score} — ${verdict?.summary}`);

db.prepare("UPDATE jobs SET status = 'scored' WHERE id = ?").run(row.id);
await syncBoard();

const jobRow = db.prepare("SELECT * FROM jobs WHERE id = ?").get(row.id) as Record<string, unknown>;
await makePackage(jobRow);
console.log(`done: #${row.id}`);
