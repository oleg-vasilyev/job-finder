import { encodeCallbackData } from "#shared/telegram/callback-data.ts";
import { CallbackAction } from "#shared/telegram/callback-actions.ts";
import { copy } from "#application/copy.en.ts";
import type { InlineKeyboard } from "#shared/telegram/inline-keyboard.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export interface ApprovalCard {
  text: string;
  keyboard: InlineKeyboard;
}

export function approvalCard(job: JobRecord, trelloCardUrl: string): ApprovalCard {
  return {
    text: copy.approvalCard(String(job.score), job.title, job.company),
    keyboard: [
      [
        { text: copy.buttonJob, url: job.url },
        { text: copy.buttonTrelloCard, url: trelloCardUrl },
      ],
      [
        { text: copy.buttonApplied, callback_data: encodeCallbackData(CallbackAction.Done, job.id) },
        { text: copy.buttonCancel, callback_data: encodeCallbackData(CallbackAction.Cancel, job.id) },
      ],
    ],
  };
}
