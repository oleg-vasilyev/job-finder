import { db } from "../../shared/db.ts";


export type JobRow = Record<string, unknown>;

// All the job-table access the bot needs, behind named queries so the handlers
// stay free of raw SQL.
export const jobs = {
  byId(id: number): JobRow | undefined {
    return db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as JobRow | undefined;
  },

  findByUrl(url: string): JobRow | undefined {
    return db
      .prepare("SELECT id, title, company, status FROM jobs WHERE url = ? OR url LIKE ?")
      .get(url, `${url}%`) as JobRow | undefined;
  },

  latestIdByUrl(url: string): number | undefined {
    const row = db.prepare("SELECT id FROM jobs WHERE url = ? ORDER BY id DESC LIMIT 1").get(url) as
      | { id: number }
      | undefined;
    return row?.id;
  },

  // Jobs whose Trello card is one of the given card ids, best score first.
  inCards(cardIds: Set<string>): JobRow[] {
    return (
      db
        .prepare(
          "SELECT id, title, company, location, score, score_json, url, trello_card_id FROM jobs WHERE trello_card_id IS NOT NULL ORDER BY score DESC"
        )
        .all() as JobRow[]
    ).filter((job) => cardIds.has(String(job.trello_card_id)));
  },

  // A card that has just landed in "Ready to approve" and hasn't been presented yet.
  pendingApprovalByCard(cardId: string): JobRow | undefined {
    return db
      .prepare("SELECT * FROM jobs WHERE trello_card_id = ? AND approval_notified_at IS NULL")
      .get(cardId) as JobRow | undefined;
  },

  setStatus(id: number, status: string): void {
    db.prepare("UPDATE jobs SET status = ? WHERE id = ?").run(status, id);
  },

  markApplied(id: number): void {
    db.prepare("UPDATE jobs SET status = 'applied', applied_at = datetime('now') WHERE id = ?").run(id);
  },

  // Clear the "already presented" flag for cards no longer in the column, so
  // dragging a card back in fires the approval flow again.
  clearApprovalFlagExcept(cardIds: string[]): void {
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
