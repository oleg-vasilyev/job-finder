import { JobStatus } from "#shared/jobs/job-states.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { listIdByName } from "#shared/trello/board-lists.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";


const id = Number(process.argv[2]);
const job = jobs.byId(id);
if (!job) {throw new Error(`job #${id} not found`);}
if (job.trello_card_id) {
  await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(COLUMNS.rejected) });
  await trello(`/cards/${job.trello_card_id}/actions/comments`, "POST", {
    text: "Job pulled by the employer (posting removed from the ATS).",
  });
}
jobs.setStatus(id, JobStatus.Closed);
console.log(`#${id} ${job.title} — closed`);
