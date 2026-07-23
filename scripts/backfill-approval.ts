// Помечает карточки, уже лежащие в «Готово к апруву», как уведомлённые,
// чтобы новый вотчер колонки не прислал их повторно.
import { db } from "../src/db.ts";
import { trello, listIdByName } from "../src/lib/trello.ts";
import { COLUMNS } from "../src/lib/columns.ts";

const listId = await listIdByName(COLUMNS.readyToApprove);
const cards = (await trello(`/lists/${listId}/cards?fields=id,name`)) as Array<{
  id: string;
  name: string;
}>;
const stmt = db.prepare(
  "UPDATE jobs SET approval_notified_at = datetime('now') WHERE trello_card_id = ? AND approval_notified_at IS NULL"
);
for (const card of cards) {
  const res = stmt.run(card.id);
  console.log(`${res.changes > 0 ? "marked" : "skip  "} ${card.name}`);
}
console.log(`total in column: ${cards.length}`);
