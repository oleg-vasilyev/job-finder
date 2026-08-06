import { db } from "#shared/repository/connection.ts";
import { JobSource, JobStatus } from "#shared/jobs/job-states.ts";
import { nullableText, num, text } from "#shared/repository/column-values.ts";
import { linkedInJobUrlPatterns, startingWith } from "#shared/repository/like-patterns.ts";
import {
  toActiveApplication,
  toArchivedListing,
  toBoardCandidate,
  toBoardListing,
  toEnrichTarget,
  toInsertValues,
  toJobRecord,
  toJobSummary,
  toReviewCard,
  toRunTotals,
  toScorableJob,
  toStatusCount,
  type Row,
} from "#shared/repository/row-records.ts";
import type {
  BotStateRepository,
  JobsRepository,
  MailRepository,
  RunsRepository,
} from "#shared/repository/repository-contract.ts";


const NOTHING = 0;

const rows = (result: unknown[]): Row[] => result as Row[];

const row = (result: unknown): Row | undefined => result as Row | undefined;

const insertStatement = db.prepare(`
  INSERT OR IGNORE INTO jobs (fingerprint, source, source_id, title, company, location, url, description, salary, tags, posted_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

export const sqliteJobsRepository: JobsRepository = {
  byId(id) {
    const found = row(db.prepare("SELECT * FROM jobs WHERE id = ?").get(id));

    return found && toJobRecord(found);
  },

  findByUrl(url) {
    const found = row(
      db
        .prepare(
          "SELECT id, title, company, status FROM jobs WHERE url = ? OR url LIKE ? ESCAPE '\\'"
        )
        .get(url, startingWith(url))
    );

    return found && toJobSummary(found);
  },

  latestIdByUrl(url) {
    const found = row(
      db.prepare("SELECT id FROM jobs WHERE url = ? ORDER BY id DESC LIMIT 1").get(url)
    );

    return found && num(found["id"]);
  },

  existsFromLinkedIn(linkedInJobId) {
    const url = linkedInJobUrlPatterns(linkedInJobId);

    return (
      db
        .prepare(
          `SELECT 1 FROM jobs
             WHERE source_id = ?
                OR url LIKE ? ESCAPE '\\'
                OR url LIKE ? ESCAPE '\\'
                OR url LIKE ? ESCAPE '\\'`
        )
        .get(linkedInJobId, url.atEnd, url.beforePath, url.beforeQuery) !== undefined
    );
  },

  unscored() {
    return rows(
      db
        .prepare(
          `SELECT id, title, company, location, salary, tags, description FROM jobs WHERE status = '${JobStatus.New}'`
        )
        .all()
    ).map(toScorableJob);
  },

  scorableById(id) {
    const found = row(
      db
        .prepare(
          "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE id = ?"
        )
        .get(id)
    );

    return found && toScorableJob(found);
  },

  scoreJson(id) {
    const found = row(db.prepare("SELECT score_json FROM jobs WHERE id = ?").get(id));

    return found ? (nullableText(found["score_json"]) ?? undefined) : undefined;
  },

  readyForBoard() {
    return rows(
      db
        .prepare(
          `SELECT id, title, company, location, salary, url, source, score, score_json FROM jobs WHERE status = '${JobStatus.Scored}' AND trello_card_id IS NULL ORDER BY score DESC`
        )
        .all()
    ).map(toBoardCandidate);
  },

  readyForPackaging(minScore) {
    return rows(
      db
        .prepare(
          `SELECT * FROM jobs WHERE status = '${JobStatus.OnBoard}' AND score >= ? AND package_dir IS NULL ORDER BY score DESC`
        )
        .all(minScore)
    ).map(toJobRecord);
  },

  needingDescription(limit) {
    return rows(
      db
        .prepare(
          `SELECT id, url FROM jobs WHERE status = '${JobStatus.New}' AND source = '${JobSource.LinkedInGuest}' AND (description = '' OR description IS NULL) LIMIT ?`
        )
        .all(limit)
    ).map(toEnrichTarget);
  },

  activeApplications(limit) {
    return rows(
      db
        .prepare(
          `SELECT id, title, company FROM jobs WHERE status IN ('${JobStatus.Applied}', '${JobStatus.OnBoard}', '${JobStatus.Interview}') ORDER BY id DESC LIMIT ?`
        )
        .all(limit)
    ).map(toActiveApplication);
  },

  byCardIds(cardIds) {
    return rows(
      db
        .prepare(
          "SELECT id, title, company, location, score, score_json, url, trello_card_id FROM jobs WHERE trello_card_id IS NOT NULL ORDER BY score DESC"
        )
        .all()
    )
      .map(toReviewCard)
      .filter((job) => cardIds.has(String(job.trello_card_id)));
  },

  countOnBoard() {
    const counted = db
      .prepare(`SELECT COUNT(*) AS count FROM jobs WHERE status = '${JobStatus.OnBoard}'`)
      .get() as Row;

    return num(counted["count"]);
  },

  countAll() {
    const counted = db.prepare("SELECT COUNT(*) AS count FROM jobs").get() as Row;

    return num(counted["count"]);
  },

  awaitingApprovalByCard(cardId) {
    const found = row(
      db
        .prepare("SELECT * FROM jobs WHERE trello_card_id = ? AND approval_notified_at IS NULL")
        .get(cardId)
    );

    return found && toJobRecord(found);
  },

  onBoard() {
    return rows(
      db
        .prepare(
          `SELECT id, title, company, location, score FROM jobs WHERE status = '${JobStatus.OnBoard}' ORDER BY score DESC`
        )
        .all()
    ).map(toBoardListing);
  },

  archived() {
    return rows(
      db
        .prepare(
          `SELECT title, company, location, score, score_json FROM jobs WHERE status = '${JobStatus.Archived}' ORDER BY score DESC`
        )
        .all()
    ).map(toArchivedListing);
  },

  countsByStatus() {
    return rows(
      db.prepare("SELECT status, COUNT(*) AS count FROM jobs GROUP BY status").all()
    ).map(toStatusCount);
  },

  insert(job) {
    return insertStatement.run(...toInsertValues(job)).changes > NOTHING;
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
    db.prepare(`UPDATE jobs SET trello_card_id = ?, status = '${JobStatus.OnBoard}' WHERE id = ?`).run(
      cardId,
      id
    );
  },

  setStatus(id, status) {
    db.prepare("UPDATE jobs SET status = ? WHERE id = ?").run(status, id);
  },

  markApplied(id) {
    db.prepare(`UPDATE jobs SET status = '${JobStatus.Applied}', applied_at = datetime('now') WHERE id = ?`).run(
      id
    );
  },

  markApprovalNotified(id) {
    db.prepare("UPDATE jobs SET approval_notified_at = datetime('now') WHERE id = ?").run(id);
  },

  clearApprovalFlagExcept(cardIds) {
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
    return toRunTotals(
      row(
        db
          .prepare(
            `SELECT COUNT(*) AS passes,
                    COALESCE(SUM(fetched), 0)  AS fetched,
                    COALESCE(SUM(relevant), 0) AS relevant,
                    COALESCE(SUM(added), 0)    AS added,
                    COALESCE(SUM(boarded), 0)  AS boarded
             FROM runs WHERE ran_at >= ?`
          )
          .get(since)
      )
    );
  },
};

export const sqliteBotStateRepository: BotStateRepository = {
  get(key) {
    const found = row(db.prepare("SELECT value FROM bot_state WHERE key = ?").get(key));

    return found ? text(found["value"]) : undefined;
  },

  set(key, value) {
    db.prepare(
      "INSERT INTO bot_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(key, value);
  },
};

export const sqliteMailRepository: MailRepository = {
  wasProcessed(messageId) {
    return (
      db.prepare("SELECT 1 FROM mail_processed WHERE message_id = ?").get(messageId) !== undefined
    );
  },

  markProcessed(messageId) {
    db.prepare("INSERT OR IGNORE INTO mail_processed (message_id) VALUES (?)").run(messageId);
  },
};
