import { encodeCallbackData } from "#shared/telegram/callback-data.ts";
import { copy } from "#application/copy.en.ts";
import type { InlineKeyboard } from "#shared/telegram/inline-keyboard.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export interface ApprovalCard {
  text: string;
  keyboard: InlineKeyboard;
}

// The message that ends the packaging flow: both links, then the two answers
// the candidate can give. `done:` and `cancel:` are the callback prefixes the
// listener routes on.
export function approvalCard(job: JobRecord, trelloCardUrl: string): ApprovalCard {
  return {
    text: copy.approvalCard(String(job.score), job.title, job.company),
    keyboard: [
      [
        { text: copy.buttonJob, url: job.url },
        { text: copy.buttonTrelloCard, url: trelloCardUrl },
      ],
      [
        { text: copy.buttonApplied, callback_data: encodeCallbackData("done", job.id) },
        { text: copy.buttonCancel, callback_data: encodeCallbackData("cancel", job.id) },
      ],
    ],
  };
}
