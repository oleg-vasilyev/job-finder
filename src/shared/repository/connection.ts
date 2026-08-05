import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { config } from "#shared/config/config-instance.ts";


// Connection and schema only. Queries live in shared/repository/sqlite.ts —
// nothing outside that file should import `db`.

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

// Columns added after the initial schema; ignore "duplicate column" on re-run.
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

// One row per radar pass. The jobs table only knows what was kept, so the
// funnel — how much was looked at, how much survived the filter — would be lost
// without this.
db.exec(`
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ran_at TEXT NOT NULL DEFAULT (datetime('now')),
  fetched INTEGER NOT NULL DEFAULT 0,
  relevant INTEGER NOT NULL DEFAULT 0,
  added INTEGER NOT NULL DEFAULT 0,
  boarded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_runs_ran_at ON runs(ran_at);
`);

// Small key/value corner for things the bot has to remember across restarts,
// like the day it last sent the morning report.
db.exec(`
CREATE TABLE IF NOT EXISTS bot_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);
