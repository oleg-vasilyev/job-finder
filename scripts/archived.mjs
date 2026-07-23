import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("data/jobs.db");
for (const r of db
  .prepare("SELECT score, title, company, location, score_json FROM jobs WHERE status='archived' ORDER BY score DESC")
  .all()) {
  const meta = JSON.parse(r.score_json ?? "{}");
  console.log(`${r.score} | ${r.title} | ${r.company} | ${r.location} | ${meta.summary ?? ""}`);
}
