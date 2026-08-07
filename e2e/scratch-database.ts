import { DatabaseSync } from "node:sqlite";

// The database the bot runs on, wiped between scenarios and seeded to look like
// a search that already happened. It lives inside the scratch home, which is
// deleted whole before the first scenario — so there is nothing to clean up here.
//
// The schema is never written here. The bot applies it at startup, so seeding
// runs *after* the process is up — which costs a second of ordering and keeps
// `e2e/` from carrying a copy of the schema that could drift from the real one.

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
  const db = new DatabaseSync(dbPath);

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

export interface JobRow {
  readonly title: string;
  readonly company: string;
  readonly source: string;
  readonly status: string;
  readonly score: number | null;
  readonly description: string;
}

export const storedJobs = (dbPath: string): readonly JobRow[] =>
  withDatabase(dbPath, (db) =>
    (
      db
        .prepare("SELECT title, company, source, status, score, description FROM jobs ORDER BY id")
        .all() as Record<string, unknown>[]
    ).map((row) => ({
      title: String(row["title"]),
      company: String(row["company"]),
      source: String(row["source"]),
      status: String(row["status"]),
      score: row["score"] === null ? null : Number(row["score"]),
      description: String(row["description"]),
    }))
  );

// A row that disappears under the bot's feet: the operator's chat still holds the
// message, its buttons still carry the id, and there is nothing behind it.
export const forgetJob = (dbPath: string, jobId: number): void => {
  withDatabase(dbPath, (db) => {
    db.prepare("DELETE FROM jobs WHERE id = ?").run(jobId);
  });
};

export interface StoredJob {
  readonly status: string;
  readonly applied_at: string | null;
  readonly approval_notified_at: string | null;
  readonly package_dir: string | null;
}

const textOrNothing = (value: unknown): string | null => (value === null ? null : String(value));

export const storedJob = (dbPath: string, jobId: number): StoredJob =>
  withDatabase(dbPath, (db) => {
    const found = db
      .prepare(
        "SELECT status, applied_at, approval_notified_at, package_dir FROM jobs WHERE id = ?"
      )
      .get(jobId) as Record<string, unknown>;

    return {
      status: String(found["status"]),
      applied_at: textOrNothing(found["applied_at"]),
      approval_notified_at: textOrNothing(found["approval_notified_at"]),
      package_dir: textOrNothing(found["package_dir"]),
    };
  });
