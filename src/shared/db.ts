import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { rootDir } from "./env.ts";
import { config } from "./config.ts";
import type { RawJob } from "./types.ts";


// Cap a stored description so a single posting can't bloat the DB.
const DESCRIPTION_CHARS = 8000;

const dbFile = resolve(rootDir, config.dbPath);
mkdirSync(dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);

db.exec(`
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fingerprint TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  source_id TEXT,
  title TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  location TEXT DEFAULT '',
  url TEXT NOT NULL,
  description TEXT DEFAULT '',
  salary TEXT DEFAULT '',
  tags TEXT DEFAULT '',
  posted_at TEXT,
  found_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'new',
  score INTEGER,
  score_json TEXT,
  trello_card_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
`);

db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA busy_timeout = 5000");

try {
  db.exec("ALTER TABLE jobs ADD COLUMN package_dir TEXT");
} catch {}
try {
  db.exec("ALTER TABLE jobs ADD COLUMN applied_at TEXT");
} catch {}
try {
  db.exec("ALTER TABLE jobs ADD COLUMN approval_notified_at TEXT");
} catch {}

db.exec(`
CREATE TABLE IF NOT EXISTS mail_processed (
  message_id TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

function fingerprint(job: RawJob): string {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const company = norm(job.company) || new URL(job.url).hostname;
  return `${company}|${norm(job.title)}`;
}

const insertStmt = db.prepare(`
  INSERT OR IGNORE INTO jobs (fingerprint, source, source_id, title, company, location, url, description, salary, tags, posted_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

export function insertJob(job: RawJob): boolean {
  const result = insertStmt.run(
    fingerprint(job),
    job.source,
    job.sourceId ?? null,
    job.title.trim(),
    job.company.trim(),
    job.location?.trim() ?? "",
    job.url,
    (job.description ?? "").slice(0, DESCRIPTION_CHARS),
    job.salary ?? "",
    (job.tags ?? []).join(","),
    job.postedAt ?? null
  );
  return result.changes > 0;
}
