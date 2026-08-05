import { db } from "#shared/repository/connection.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";
import type {
  ActiveApplication,
  ArchivedListing,
  BoardCandidate,
  BoardListing,
  BotStateRepository,
  EnrichTarget,
  JobRecord,
  JobsRepository,
  JobSummary,
  MailRepository,
  ReviewCard,
  RunsRepository,
  RunTotals,
  ScorableJob,
  StatusCount,
} from "#shared/repository/types.ts";


// Cap a stored description so a single posting can't bloat the DB.
const DESCRIPTION_CHARS = 8000;

// Dedup key: a job is "the same" if company + title match, normalised.
function fingerprint(job: RawJob): string {
  const normalise = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
  const company = normalise(job.company) || new URL(job.url).hostname;
  return `${company}|${normalise(job.title)}`;
}

const insertStatement = db.prepare(`
  INSERT OR IGNORE INTO jobs (fingerprint, source, source_id, title, company, location, url, description, salary, tags, posted_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

// The one and only place that knows the jobs table exists.
export const sqliteJobsRepository: JobsRepository = {
  byId(id) {
    return db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as JobRecord | undefined;
  },

  findByUrl(url) {
    return db
      .prepare("SELECT id, title, company, status FROM jobs WHERE url = ? OR url LIKE ?")
      .get(url, `${url}%`) as JobSummary | undefined;
  },

  latestIdByUrl(url) {
    const row = db.prepare("SELECT id FROM jobs WHERE url = ? ORDER BY id DESC LIMIT 1").get(url) as
      | { id: number }
      | undefined;
    return row?.id;
  },

  existsFromLinkedIn(linkedInJobId) {
    const row = db
      .prepare("SELECT 1 FROM jobs WHERE source_id = ? OR url LIKE ?")
      .get(linkedInJobId, `%/jobs/view/${linkedInJobId}%`);
    return row !== undefined;
  },

  unscored() {
    return db
      .prepare(
        "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE status = 'new'"
      )
      .all() as ScorableJob[];
  },

  scorableById(id) {
    return db
      .prepare(
        "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE id = ?"
      )
      .get(id) as ScorableJob | undefined;
  },

  scoreJson(id) {
    const row = db.prepare("SELECT score_json FROM jobs WHERE id = ?").get(id) as
      | { score_json: string | null }
      | undefined;
    return row?.score_json ?? undefined;
  },

  readyForBoard() {
    return db
      .prepare(
        "SELECT id, title, company, location, salary, url, source, score, score_json FROM jobs WHERE status = 'scored' AND trello_card_id IS NULL ORDER BY score DESC"
      )
      .all() as BoardCandidate[];
  },

  readyForPackaging(minScore) {
    return db
      .prepare(
        "SELECT * FROM jobs WHERE status = 'on_board' AND score >= ? AND package_dir IS NULL ORDER BY score DESC"
      )
      .all(minScore) as unknown as JobRecord[];
  },

  needingDescription(limit) {
    return db
      .prepare(
        "SELECT id, url FROM jobs WHERE status = 'new' AND source = 'linkedin-guest' AND (description = '' OR description IS NULL) LIMIT ?"
      )
      .all(limit) as EnrichTarget[];
  },

  activeApplications(limit) {
    return db
      .prepare(
        "SELECT id, title, company FROM jobs WHERE status IN ('applied', 'on_board', 'interview') ORDER BY id DESC LIMIT ?"
      )
      .all(limit) as ActiveApplication[];
  },

  byCardIds(cardIds) {
    return (
      db
        .prepare(
          "SELECT id, title, company, location, score, score_json, url, trello_card_id FROM jobs WHERE trello_card_id IS NOT NULL ORDER BY score DESC"
        )
        .all() as ReviewCard[]
    ).filter((job) => cardIds.has(String(job.trello_card_id)));
  },

  countOnBoard() {
    const row = db
      .prepare("SELECT COUNT(*) AS count FROM jobs WHERE status = 'on_board'")
      .get() as { count: number };

    return row.count;
  },

  awaitingApprovalByCard(cardId) {
    return db
      .prepare("SELECT * FROM jobs WHERE trello_card_id = ? AND approval_notified_at IS NULL")
      .get(cardId) as JobRecord | undefined;
  },

  onBoard() {
    return db
      .prepare(
        "SELECT id, title, company, location, score FROM jobs WHERE status = 'on_board' ORDER BY score DESC"
      )
      .all() as BoardListing[];
  },

  archived() {
    return db
      .prepare(
        "SELECT title, company, location, score, score_json FROM jobs WHERE status = 'archived' ORDER BY score DESC"
      )
      .all() as ArchivedListing[];
  },

  countsByStatus() {
    return db
      .prepare("SELECT status, COUNT(*) AS count FROM jobs GROUP BY status")
      .all() as unknown as StatusCount[];
  },

  insert(job) {
    const result = insertStatement.run(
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
  },

  saveScore(id, score, scoreJson, status) {
    db.prepare("UPDATE jobs SET score = ?, score_json = ?, status = ? WHERE id = ?").run(
      score,
      scoreJson,
      status,
      id
    );
  },

  saveDescription(id, description) {
    db.prepare("UPDATE jobs SET description = ? WHERE id = ?").run(description, id);
  },

  savePackageDir(id, packageDir) {
    db.prepare("UPDATE jobs SET package_dir = ? WHERE id = ?").run(packageDir, id);
  },

  attachCard(id, cardId) {
    db.prepare("UPDATE jobs SET trello_card_id = ?, status = 'on_board' WHERE id = ?").run(cardId, id);
  },

  setStatus(id, status) {
    db.prepare("UPDATE jobs SET status = ? WHERE id = ?").run(status, id);
  },

  markApplied(id) {
    db.prepare("UPDATE jobs SET status = 'applied', applied_at = datetime('now') WHERE id = ?").run(id);
  },

  markApprovalNotified(id) {
    db.prepare("UPDATE jobs SET approval_notified_at = datetime('now') WHERE id = ?").run(id);
  },

  // Clear the "already presented" flag for cards no longer in the column, so
  // dragging a card back in fires the approval flow again.
  clearApprovalFlagExcept(cardIds) {
    if (cardIds.length === 0) {
      db.prepare("UPDATE jobs SET approval_notified_at = NULL WHERE approval_notified_at IS NOT NULL").run();
      return;
    }

    const placeholders = cardIds.map(() => "?").join(",");
    db.prepare(
      `UPDATE jobs SET approval_notified_at = NULL
       WHERE approval_notified_at IS NOT NULL AND trello_card_id IS NOT NULL
         AND trello_card_id NOT IN (${placeholders})`
    ).run(...cardIds);
  },
};

export const sqliteRunsRepository: RunsRepository = {
  record(stats) {
    db.prepare("INSERT INTO runs (fetched, relevant, added, boarded) VALUES (?, ?, ?, ?)").run(
      stats.fetched,
      stats.relevant,
      stats.added,
      stats.boarded
    );
  },

  totalsSince(since) {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS passes,
                COALESCE(SUM(fetched), 0)  AS fetched,
                COALESCE(SUM(relevant), 0) AS relevant,
                COALESCE(SUM(added), 0)    AS added,
                COALESCE(SUM(boarded), 0)  AS boarded
         FROM runs WHERE ran_at >= ?`
      )
      .get(since) as unknown as RunTotals;

    return row;
  },
};

export const sqliteBotStateRepository: BotStateRepository = {
  get(key) {
    const row = db.prepare("SELECT value FROM bot_state WHERE key = ?").get(key) as
      | { value: string }
      | undefined;
    return row?.value;
  },

  set(key, value) {
    db.prepare(
      "INSERT INTO bot_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(key, value);
  },
};

export const sqliteMailRepository: MailRepository = {
  wasProcessed(messageId) {
    return db.prepare("SELECT 1 FROM mail_processed WHERE message_id = ?").get(messageId) !== undefined;
  },

  markProcessed(messageId) {
    db.prepare("INSERT OR IGNORE INTO mail_processed (message_id) VALUES (?)").run(messageId);
  },
};
