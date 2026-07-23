import { pathToFileURL } from "node:url";
import { db } from "./db.ts";
import { config } from "./config.ts";
import { trello, boardId } from "./lib/trello.ts";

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
    if (!found) throw new Error(`Trello list "${name}" not found on board`);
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
    const listName = score >= config.thresholds.prepare ? "Inbox" : "Посмотреть";
    const descLines = [
      `**ID вакансии:** #${row.id} (для команд бота: \`pkg ${row.id}\`)`,
      `**Ссылка:** ${row.url}`,
      `**Локация:** ${row.location || "—"}`,
      `**Зарплата:** ${row.salary || "не указана"}`,
      `**Источник:** ${row.source}`,
      "",
      `**Резюме:** ${meta.summary ?? "—"}`,
      `**Совпало:** ${(meta.matched ?? []).join(", ") || "—"}`,
      `**Пробелы:** ${(meta.gaps ?? []).join(", ") || "—"}`,
      `**Ред-флаги:** ${(meta.red_flags ?? []).join(", ") || "нет"}`,
      `**Тип роли:** ${meta.role_type === "em" ? "Engineering Manager" : "IC"}`,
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
    await new Promise((r) => setTimeout(r, 300));
  }
  console.log(`board: ${added.length} cards created`);
  return added;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await syncBoard();
}
