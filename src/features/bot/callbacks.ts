import { COLUMNS } from "#shared/trello/board-columns.ts";
import { editMessageText, sendTelegram, type TelegramMessage } from "#shared/telegram/telegram-client.ts";
import { presentForApproval } from "#application/package.ts";
import { jobs, type JobRecord } from "#shared/repository/repository-instance.ts";
import { moveCard } from "#bot/flows.ts";
import { pendingCancel } from "#bot/pending-cancel.ts";


interface CallbackContext {
  job: JobRecord;
  label: string;
  message?: TelegramMessage;
}

interface CallbackAction {
  // Toast shown when the button is pressed, before `run`.
  ack: string;
  run(context: CallbackContext): Promise<void>;
}

// Drop the buttons on the source message so it can't be actioned twice.
async function finalize(message: TelegramMessage | undefined, text: string): Promise<void> {
  if (message) {
    await editMessageText(message.chat.id, message.message_id, text);
  }
}

// Declarative map of inline-button actions. The dispatcher answers the callback
// with `ack`, then runs `run` — no `action === "..."` ladder.
export const callbackActions: Record<string, CallbackAction> = {
  approve: {
    ack: "Approving…",
    async run({ job, label, message }) {
      await finalize(message, `✅ Approved: ${label}\nPreparing the package…`);
      await moveCard(job, COLUMNS.readyToApprove);
      await presentForApproval(job); // builds package (if needed), scans form, sends the approval card
    },
  },

  decline: {
    ack: "Declined",
    async run({ job, label, message }) {
      await moveCard(job, COLUMNS.rejected);
      jobs.setStatus(Number(job.id), "skipped");
      await finalize(message, `🚫 Declined: ${label}`);
    },
  },

  done: {
    ack: "Marked as applied",
    async run({ job, label, message }) {
      await moveCard(job, COLUMNS.applied);
      jobs.markApplied(Number(job.id));
      await finalize(message, `✅ Applied: ${label}`);
    },
  },

  cancel: {
    ack: "Send the reason",
    async run({ job, label, message }) {
      pendingCancel.arm(Number(job.id));
      await finalize(message, `🚫 Cancelling: ${label}`);
      await sendTelegram(`Why are you cancelling "${label}"? Send the reason in one message.`);
    },
  },
};
