// Marks a job as closed (pulled by the employer): node scripts/close-job.ts <id>
import { db } from "../src/shared/db.ts";
import { trello, listIdByName } from "../src/integrations/trello.ts";
import { COLUMNS } from "../src/shared/columns.ts";

const id = Number(process.argv[2]);
const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
if (!job) {throw new Error(`job #${id} not found`);}
if (job.trello_card_id) {
  await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(COLUMNS.rejected) });
  await trello(`/cards/${job.trello_card_id}/actions/comments`, "POST", {
    text: "Job pulled by the employer (posting removed from the ATS).",
  });
}
db.prepare("UPDATE jobs SET status = 'closed' WHERE id = ?").run(id);
console.log(`#${id} ${job.title} — closed`);
