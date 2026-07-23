// Правит название компании у вакансии и синхронизирует карточку Trello:
// node scripts/fix-company.ts <jobId> "Новое название"
import { renameSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { db } from "../src/db.ts";
import { trello } from "../src/lib/trello.ts";
import { attachPackageToCard } from "../src/package.ts";

const id = Number(process.argv[2]);
const newCompany = process.argv[3];
if (!id || !newCompany) throw new Error('usage: node scripts/fix-company.ts <jobId> "Company"');

const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown>;
if (!job) throw new Error(`job #${id} not found`);

db.prepare("UPDATE jobs SET company = ? WHERE id = ?").run(newCompany, id);

const slug = newCompany.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
if (job.package_dir) {
  const dir = String(job.package_dir);
  const pdf = readdirSync(dir).find((f) => f.endsWith(".pdf"));
  if (pdf) {
    const renamed = `Aleh_Vasilyeu_CV_${slug}.pdf`;
    if (pdf !== renamed) {
      renameSync(resolve(dir, pdf), resolve(dir, renamed));
      console.log(`pdf renamed → ${renamed}`);
    }
  }
}

if (job.trello_card_id) {
  await trello(`/cards/${job.trello_card_id}`, "PUT", {
    name: `[${job.score}] ${job.title} — ${newCompany}`,
  });
  const updated = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown>;
  await attachPackageToCard(updated);
  console.log("trello card renamed and package re-attached");
}
console.log(`#${id}: company → ${newCompany}`);
