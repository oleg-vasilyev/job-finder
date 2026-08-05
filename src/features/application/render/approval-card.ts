import { copy } from "#application/copy.en.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export interface InlineButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export interface ApprovalCard {
  text: string;
  keyboard: InlineButton[][];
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
        { text: copy.buttonApplied, callback_data: `done:${job.id}` },
        { text: copy.buttonCancel, callback_data: `cancel:${job.id}` },
      ],
    ],
  };
}
