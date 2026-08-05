import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { approvalCard } from "#application/render/approval-card.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


// The card's short URL is fetched rather than built: Trello's shortUrl is the
// only link that opens the card in the app on a phone.
export async function sendApprovalCard(job: JobRecord): Promise<void> {
  if (!job.trello_card_id) {
    return;
  }

  const card = (await trello(`/cards/${job.trello_card_id}`, "GET")) as { shortUrl: string };
  const { text, keyboard } = approvalCard(job, card.shortUrl);

  await sendTelegram(text, { reply_markup: { inline_keyboard: keyboard } });
}
