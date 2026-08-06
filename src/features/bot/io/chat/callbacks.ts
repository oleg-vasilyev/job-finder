import { editMessageText, sendTelegram } from "#shared/telegram/telegram-client.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { CallbackAction } from "#shared/telegram/callback-actions.ts";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { presentForApproval } from "#application/package.ts";
import { copy } from "#bot/copy.en.ts";
import { moveCard } from "#bot/io/chat/card-moves.ts";
import type { PendingCancel } from "#bot/io/chat/pending-cancel.ts";
import type { TelegramMessage } from "#shared/telegram/telegram-client.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export interface CallbackContext {
  job: JobRecord;
  label: string;
  message?: TelegramMessage;
}

export interface CallbackHandler {
  ack: string;
  run(context: CallbackContext): Promise<void>;
}

export function createCallbackActions(
  pendingCancel: PendingCancel
): Record<CallbackAction, CallbackHandler> {
  return {
    [CallbackAction.Approve]: {
      ack: copy.ackApprove,
      async run({ job, label, message }) {
        await finalize(message, copy.approved(label));
        await moveCard(job, COLUMNS.readyToApprove);
        await presentForApproval(job);
      },
    },

    [CallbackAction.Decline]: {
      ack: copy.ackDecline,
      async run({ job, label, message }) {
        await moveCard(job, COLUMNS.rejected);
        jobs.setStatus(job.id, JobStatus.Skipped);
        await finalize(message, copy.declined(label));
      },
    },

    [CallbackAction.Done]: {
      ack: copy.ackDone,
      async run({ job, label, message }) {
        await moveCard(job, COLUMNS.applied);
        jobs.markApplied(job.id);
        await finalize(message, copy.applied(label));
      },
    },

    [CallbackAction.Cancel]: {
      ack: copy.ackCancel,
      async run({ job, label, message }) {
        pendingCancel.arm(job.id);
        await finalize(message, copy.cancelling(label));
        await sendTelegram(copy.askCancelReason(label));
      },
    },
  };
}

async function finalize(message: TelegramMessage | undefined, text: string): Promise<void> {
  if (message) {
    await editMessageText(message.chat.id, message.message_id, text);
  }
}
