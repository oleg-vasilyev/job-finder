// Помечает вакансию закрытой (снята работодателем): node scripts/close-job.ts <id>
import { db } from "../src/db.ts";
import { trello, listIdByName } from "../src/lib/trello.ts";

const id = Number(process.argv[2]);
const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
if (!job) throw new Error(`job #${id} not found`);
if (job.trello_card_id) {
  await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName("Отказ / Архив") });
  await trello(`/cards/${job.trello_card_id}/actions/comments`, "POST", {
    text: "Вакансия снята работодателем (постинг удалён из ATS).",
  });
}
db.prepare("UPDATE jobs SET status = 'closed' WHERE id = ?").run(id);
console.log(`#${id} ${job.title} — closed`);
