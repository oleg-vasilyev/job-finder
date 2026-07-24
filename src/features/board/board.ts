import { pathToFileURL } from "node:url";
import { db } from "../../shared/db.ts";
import { config } from "../../shared/config.ts";
import { trello, boardId } from "../../integrations/trello.ts";
import { COLUMNS } from "../../shared/columns.ts";
import { createLogger } from "../../shared/logger.ts";


const log = createLogger("board");

// Pause between Trello card creations so we stay under the API rate limit.
const CARD_THROTTLE_MS = 300;

export interface BoardedJob {
  id: number;
  title: string;
  company: string;
  location: string;
  url: string;
  score: number;
  summary: string;
  list: string;
}

export async function syncBoard(): Promise<BoardedJob[]> {
  const lists = (await trello(`/boards/${boardId}/lists`, "GET")) as Array<{
    id: string;
    name: string;
  }>;
  const listId = (name: string) => {
    const found = lists.find((l) => l.name === name);
    if (!found) {
      throw new Error(`Trello list "${name}" not found on board`);
    }

    return found.id;
  };

  const rows = db
    .prepare(
      "SELECT id, title, company, location, salary, url, source, score, score_json FROM jobs WHERE status = 'scored' AND trello_card_id IS NULL ORDER BY score DESC"
    )
    .all() as Array<Record<string, unknown>>;

  const update = db.prepare("UPDATE jobs SET trello_card_id = ?, status = 'on_board' WHERE id = ?");
  const added: BoardedJob[] = [];

  for (const row of rows) {
    const score = Number(row.score);
    const meta = JSON.parse(String(row.score_json ?? "{}"));
    const listName = score >= config.thresholds.prepare ? COLUMNS.inbox : COLUMNS.review;
    const descLines = [
      `**Job ID:** #${row.id}`,
      `**Link:** ${row.url}`,
      `**Location:** ${row.location || "—"}`,
      `**Salary:** ${row.salary || "not listed"}`,
      `**Source:** ${row.source}`,
      "",
      `**Summary:** ${meta.summary ?? "—"}`,
      `**Matched:** ${(meta.matched ?? []).join(", ") || "—"}`,
      `**Gaps:** ${(meta.gaps ?? []).join(", ") || "—"}`,
      `**Red flags:** ${(meta.red_flags ?? []).join(", ") || "none"}`,
      `**Role type:** ${meta.role_type === "em" ? "Engineering Manager" : "IC"}`,
    ];

    const card = (await trello("/cards", "POST", {
      idList: listId(listName),
      name: `[${score}] ${row.title} — ${row.company}`,
      desc: descLines.join("\n"),
      pos: "bottom",
    })) as { id: string };
    update.run(card.id, row.id);
    added.push({
      id: Number(row.id),
      title: String(row.title),
      company: String(row.company),
      location: String(row.location),
      url: String(row.url),
      score,
      summary: String(meta.summary ?? ""),
      list: listName,
    });

    await new Promise((r) => setTimeout(r, CARD_THROTTLE_MS));
  }

  log.info(`${added.length} cards created`);
  return added;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await syncBoard();
}
