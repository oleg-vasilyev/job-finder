// Добавляет вакансию вручную: node scripts/add-manual-job.ts "<title>" "<company>" "<location>" "<url>" <jd-file>
import { readFileSync } from "node:fs";
import { db, insertJob } from "../src/db.ts";

const [title, company, location, url, jdFile] = process.argv.slice(2);
if (!title || !url) throw new Error("usage: add-manual-job.ts title company location url jdFile");
const description = jdFile ? readFileSync(jdFile, "utf8") : "";
const ok = insertJob({ source: "manual", title, company, location, url, description });
if (!ok) throw new Error("не вставилось — вероятно, дубль");
const row = db.prepare("SELECT id FROM jobs ORDER BY id DESC LIMIT 1").get() as { id: number };
console.log(`added job #${row.id}`);
