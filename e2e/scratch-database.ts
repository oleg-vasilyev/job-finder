import { readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

// The database the bot runs on, wiped between scenarios and seeded to look like
// a search that already happened.
//
// The schema is never written here. The bot applies it at startup, so seeding
// runs *after* the process is up — which costs a second of ordering and keeps
// `e2e/` from carrying a copy of the schema that could drift from the real one.

const projectRoot = resolve(import.meta.dirname, "..");

const SIDECARS = ["", "-wal", "-shm"];

const SCRATCH_FILES = /^job-finder\.e2e-.*\.db(-wal|-shm)?$/;

export const resetDatabase = (dbPath: string): void => {
  for (const sidecar of SIDECARS) {
    rmSync(resolve(projectRoot, `${dbPath}${sidecar}`), { force: true });
  }
};

export const forgetScratchDatabases = (): void => {
  const dataDir = resolve(projectRoot, "data");

  for (const file of readdirSync(dataDir)) {
    if (SCRATCH_FILES.test(file)) {
      rmSync(resolve(dataDir, file), { force: true });
    }
  }
};

export interface SeededJob {
  readonly title: string;
  readonly company: string;
  readonly url: string;
  readonly score: number;
  readonly summary: string;
  readonly cardId: string;
  readonly packageDir?: string;
}

const scoreJson = (job: SeededJob): string =>
  JSON.stringify({
    score: job.score,
    summary: job.summary,
    red_flags: [],
    matches: [],
    verdict: "apply",
    seniority_fit: "good",
    stack_fit: "good",
  });

const withDatabase = <T>(dbPath: string, use: (db: DatabaseSync) => T): T => {
  const db = new DatabaseSync(resolve(projectRoot, dbPath));

  try {
    return use(db);
  } finally {
    db.close();
  }
};

const TABLES = ["jobs", "runs", "bot_state", "mail_processed"];

export const emptyTables = (dbPath: string): void => {
  withDatabase(dbPath, (db) => {
    for (const table of TABLES) {
      db.exec(`DELETE FROM ${table}`);
    }
  });
};

// The daily digest is checked on every scheduler tick, so a scenario running at
// the wrong hour would get an extra message it never asked about. Saying the
// report already went out today is a property of the seeded world, not a change
// to the bot.
export const seedReportAlreadySent = (dbPath: string): void => {
  withDatabase(dbPath, (db) => {
    const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);

    db.prepare("INSERT OR REPLACE INTO bot_state (key, value) VALUES ('daily_report_sent_on', ?)")
      .run(today);
  });
};

export const seedScoredJob = (dbPath: string, job: SeededJob): number =>
  withDatabase(dbPath, (db) => {
    db.prepare(
      `INSERT INTO jobs
         (fingerprint, source, source_id, title, company, location, url, description,
          status, score, score_json, trello_card_id, package_dir)
       VALUES (?, 'remotive', ?, ?, ?, 'Remote', ?, 'A job the search already found.',
          'scored', ?, ?, ?, ?)`
    ).run(
      `fp-${job.cardId}`,
      job.cardId,
      job.title,
      job.company,
      job.url,
      job.score,
      scoreJson(job),
      job.cardId,
      job.packageDir ?? null
    );

    return Number(
      (db.prepare("SELECT id FROM jobs WHERE trello_card_id = ?").get(job.cardId) ?? {})["id"]
    );
  });

export interface StoredJob {
  readonly status: string;
  readonly applied_at: string | null;
  readonly approval_notified_at: string | null;
}

export const storedJob = (dbPath: string, jobId: number): StoredJob =>
  withDatabase(dbPath, (db) => {
    const found = db
      .prepare("SELECT status, applied_at, approval_notified_at FROM jobs WHERE id = ?")
      .get(jobId) as Record<string, unknown>;

    return {
      status: String(found["status"]),
      applied_at: found["applied_at"] === null ? null : String(found["applied_at"]),
      approval_notified_at:
        found["approval_notified_at"] === null ? null : String(found["approval_notified_at"]),
    };
  });
