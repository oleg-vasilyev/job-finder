import { listIdByName, trello } from "#shared/trello/trello-client.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export async function moveCard(job: JobRecord, column: string): Promise<void> {
  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(column) });
  }
}
