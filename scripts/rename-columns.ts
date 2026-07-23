// One-off migration: rename the live board's Russian columns to English so the
// new code (which looks up English names) finds them. Idempotent.
// Run: node scripts/rename-columns.ts
import { trello, boardId } from "../src/lib/trello.ts";

const map: Record<string, string> = {
  "Посмотреть": "Review",
  "Готово к апруву": "Ready to approve",
  "Отправлено": "Applied",
  "Интервью": "Interview",
  "Оффер": "Offer",
  "Отказ / Архив": "Rejected / Archived",
  // Inbox stays Inbox
};

const lists = (await trello(`/boards/${boardId}/lists?filter=open&fields=name`)) as Array<{
  id: string;
  name: string;
}>;
for (const l of lists) {
  const target = map[l.name];
  if (target && target !== l.name) {
    await trello(`/lists/${l.id}`, "PUT", { name: target });
    console.log(`renamed: ${l.name} → ${target}`);
  } else {
    console.log(`kept: ${l.name}`);
  }
}
