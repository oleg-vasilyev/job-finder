import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(import.meta.dirname, "..", ".env");
const env = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);

const TG = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;
const trello = (path, params = {}, method = "GET") => {
  const url = new URL(`https://api.trello.com/1${path}`);
  url.searchParams.set("key", env.TRELLO_API_KEY);
  url.searchParams.set("token", env.TRELLO_TOKEN);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return fetch(url, { method }).then(async (r) => {
    if (!r.ok) throw new Error(`Trello ${method} ${path}: ${r.status} ${await r.text()}`);
    return r.json();
  });
};

const me = await fetch(`${TG}/getMe`).then((r) => r.json());
if (!me.ok) throw new Error(`Telegram getMe failed: ${JSON.stringify(me)}`);
console.log(`telegram bot: @${me.result.username}`);

const board = await trello(`/boards/${env.TRELLO_BOARD_ID}`, { fields: "name,url,shortUrl" });
console.log(`trello board: "${board.name}" ${board.shortUrl}`);

const wanted = ["Inbox", "Посмотреть", "Готово к апруву", "Отправлено", "Интервью", "Оффер", "Отказ / Архив"];
const existing = await trello(`/boards/${env.TRELLO_BOARD_ID}/lists`, { filter: "open", fields: "name" });
const existingNames = existing.map((l) => l.name);
console.log(`existing lists: ${existingNames.join(", ") || "(none)"}`);

for (const name of wanted) {
  if (!existingNames.includes(name)) {
    await trello("/lists", { name, idBoard: board.id, pos: "bottom" }, "POST");
    console.log(`created list: ${name}`);
  }
}

const defaultNames = ["To Do", "Doing", "Done", "Нужно сделать", "В процессе", "Готово"];
for (const l of existing) {
  if (defaultNames.includes(l.name)) {
    const cards = await trello(`/lists/${l.id}/cards`, { fields: "id" });
    if (cards.length === 0) {
      await trello(`/lists/${l.id}/closed`, { value: "true" }, "PUT");
      console.log(`archived empty default list: ${l.name}`);
    }
  }
}

const text = [
  "Система на связи. Фаза 0 завершена:",
  `— борда: ${board.shortUrl}`,
  "— колонки: " + wanted.join(" → "),
  "Дальше: сборщики вакансий и скоринг (фаза 1).",
].join("\n");
const sent = await fetch(`${TG}/sendMessage`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }),
}).then((r) => r.json());
if (!sent.ok) throw new Error(`Telegram sendMessage failed: ${JSON.stringify(sent)}`);
console.log("telegram test message delivered");
