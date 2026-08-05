import { listIdByName, trello } from "#shared/trello/trello-client.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


// Move a job's Trello card into a column. A job with no card yet is not an
// error: the board sync will file it in the right column when it creates one.
export async function moveCard(job: JobRecord, column: string): Promise<void> {
  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(column) });
  }
}
