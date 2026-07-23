import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(new URL("../data/jobs.db", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
for (const r of db.prepare("SELECT score, title, company, location FROM jobs WHERE status='on_board' ORDER BY score DESC").all()) {
  console.log(`${r.score} | ${r.title} | ${r.company} | ${r.location}`);
}
console.log("---");
for (const r of db.prepare("SELECT status, COUNT(*) c FROM jobs GROUP BY status").all()) {
  console.log(r.status, r.c);
}
