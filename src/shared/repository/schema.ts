import type { DatabaseSync } from "node:sqlite";


const ALREADY_THERE = /duplicate column name/i;

const addColumnUnlessAlreadyThere = (db: DatabaseSync, column: string): void => {
  try {
    db.exec(`ALTER TABLE jobs ADD COLUMN ${column}`);
  } catch (error) {
    if (!ALREADY_THERE.test(String(error))) {
      throw error;
    }
  }
};

export function applySchema(db: DatabaseSync): void {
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

  for (const column of ["package_dir TEXT", "applied_at TEXT", "approval_notified_at TEXT"]) {
    addColumnUnlessAlreadyThere(db, column);
  }

  db.exec(`
CREATE TABLE IF NOT EXISTS mail_processed (
  message_id TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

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

  db.exec(`
CREATE TABLE IF NOT EXISTS bot_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);
}
