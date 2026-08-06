import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { shortUrlOf } from "#shared/trello/trello-answers.ts";
import { approvalCard } from "#application/render/approval-card.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export async function sendApprovalCard(job: JobRecord): Promise<void> {
  if (!job.trello_card_id) {
    return;
  }

  const shortUrl = shortUrlOf(await trello(`/cards/${job.trello_card_id}`, "GET"));
  const { text, keyboard } = approvalCard(job, shortUrl);

  await sendTelegram(text, { reply_markup: { inline_keyboard: keyboard } });
}
