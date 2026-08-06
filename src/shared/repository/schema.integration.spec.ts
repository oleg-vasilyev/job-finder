import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applySchema } from "#shared/repository/schema.ts";


const DB_FILE = join(tmpdir(), `job-finder-schema-spec-${process.pid}.db`);

const LATE_COLUMNS = ["package_dir", "applied_at", "approval_notified_at"];

const BEFORE_THE_LATE_COLUMNS = `
CREATE TABLE jobs (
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
`;

let db: DatabaseSync;

const columnsOfJobs = (): string[] =>
  db
    .prepare("PRAGMA table_info(jobs)")
    .all()
    .map((column) => String(column["name"]));

const tables = (): string[] =>
  db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((table) => String(table["name"]));

const anOldJob = (): void => {
  db.exec(
    "INSERT INTO jobs (fingerprint, source, title, url) VALUES ('fp-1', 'remotive', 'Frontend Engineer', 'https://example.com/1')"
  );
};

beforeEach(() => {
  db = new DatabaseSync(DB_FILE);
});

afterEach(() => {
  db.close();
  for (const suffix of ["", "-wal", "-shm"]) {
    rmSync(`${DB_FILE}${suffix}`, { force: true });
  }
});

describe("applySchema() against a real database", () => {
  it("should create every table the app reads", () => {
    applySchema(db);

    expect(tables()).toEqual(expect.arrayContaining(["jobs", "runs", "bot_state", "mail_processed"]));
  });

  it("should give the jobs table the columns the repository selects", () => {
    applySchema(db);

    expect(columnsOfJobs()).toEqual(expect.arrayContaining(LATE_COLUMNS));
  });

  it("should carry on when the columns are already there, which is every run after the first", () => {
    applySchema(db);

    expect(() => {
      applySchema(db);
    }).not.toThrow();
  });

  it("should add the late columns to a database created before them", () => {
    db.exec(BEFORE_THE_LATE_COLUMNS);

    applySchema(db);

    expect(columnsOfJobs()).toEqual(expect.arrayContaining(LATE_COLUMNS));
  });

  it("should keep the rows that database already held", () => {
    db.exec(BEFORE_THE_LATE_COLUMNS);
    anOldJob();

    applySchema(db);

    expect(db.prepare("SELECT title, package_dir FROM jobs").all()).toEqual([
      { title: "Frontend Engineer", package_dir: null },
    ]);
  });

  it("should hold the journal in WAL mode, so the bot reads while the search writes", () => {
    applySchema(db);

    expect(String(db.prepare("PRAGMA journal_mode").get()?.["journal_mode"])).toBe("wal");
  });

  it("should refuse a database it cannot bring to the shape the app expects", () => {
    db.exec("CREATE VIEW jobs AS SELECT 1 AS id");

    expect(() => {
      applySchema(db);
    }).toThrow();
  });

  it("should leave a database it refused half-built rather than pretend it is ready", () => {
    db.exec("CREATE TABLE jobs (id INTEGER PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE)");

    expect(() => {
      applySchema(db);
    }).toThrow(/status/);

    expect(tables()).not.toContain("runs");
  });
});
