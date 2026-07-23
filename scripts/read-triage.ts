// Читает твой ручной триаж из Trello: карточки в «Отправлено» и «Отказ / Архив»
// вместе с твоими комментариями — сырьё для калибровки промпта.
import { trello, listIdByName } from "../src/lib/trello.ts";

async function dump(listName: string): Promise<void> {
  const listId = await listIdByName(listName);
  const cards = (await trello(`/lists/${listId}/cards?fields=name,id`)) as Array<{
    id: string;
    name: string;
  }>;
  console.log(`\n=== ${listName} (${cards.length}) ===`);
  for (const card of cards) {
    const actions = (await trello(
      `/cards/${card.id}/actions?filter=commentCard&limit=20`
    )) as Array<{ type: string; data: { text?: string }; memberCreator?: { username?: string } }>;
    const userComments = actions
      .filter((a) => !a.data.text?.startsWith("**Пакет заявки готов**") && !a.data.text?.startsWith("Вакансия снята"))
      .map((a) => a.data.text?.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    console.log(`\n• ${card.name}`);
    for (const c of userComments) console.log(`   ↳ ${c}`);
  }
}

await dump("Отправлено");
await dump("Отказ / Архив");
