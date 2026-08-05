import { answerCallback, CHAT_ID, sendTelegram } from "#shared/telegram/telegram-client.ts";
import { decodeCallbackData } from "#shared/telegram/callback-data.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { copy } from "#bot/copy.en.ts";
import { isCancelReason, routeFor, urlIn } from "#bot/domain/text-route.ts";
import { addJobByUrl, cancelWithReason, sendReviewCards } from "#bot/io/flows.ts";
import type { CallbackAction } from "#bot/io/callbacks.ts";
import type { PendingCancel } from "#bot/io/pending-cancel.ts";
import type { CallbackQuery, Update } from "#shared/telegram/telegram-client.ts";


// How much of an error message to surface back to the chat.
const ERROR_TRUNC = 300;

const NOTHING = 0;

export interface Dispatcher {
  handle(update: Update): Promise<void>;
}

export function createDispatcher(
  pendingCancel: PendingCancel,
  actions: Record<string, CallbackAction>
): Dispatcher {
  const handleText = async (rawText: string): Promise<void> => {
    const text = rawText.trim();

    // A pending cancellation is waiting for its reason.
    if (pendingCancel.isArmed && isCancelReason(text)) {
      await cancelWithReason(pendingCancel.take()!, text);

      return;
    }

    try {
      await runRoute(text);
    } catch (e) {
      await sendTelegram(copy.textFailed(truncate(e)));
    }
  };

  const handleCallback = async (callback: CallbackQuery): Promise<void> => {
    const decoded = decodeCallbackData(callback.data);
    const action = decoded ? actions[decoded.action] : undefined;
    const job = decoded ? jobs.byId(decoded.jobId) : undefined;
    if (!action || !job) {
      await answerCallback(callback.id, copy.jobNotFound);

      return;
    }

    await answerCallback(callback.id, action.ack);
    try {
      await action.run({
        job,
        label: copy.jobLabel(job.title, job.company),
        message: callback.message,
      });
    } catch (e) {
      await sendTelegram(copy.actionFailed(truncate(e)));
    }
  };

  return {
    async handle(update: Update): Promise<void> {
      if (update.callback_query) {
        await handleCallback(update.callback_query);

        return;
      }

      if (update.message?.text && String(update.message.chat.id) === CHAT_ID) {
        await handleText(update.message.text);
      }
    },
  };
}

// An unrecognised message is ignored rather than answered: the chat is also
// where the bot talks to itself, and a "what?" per digest is noise.
async function runRoute(text: string): Promise<void> {
  switch (routeFor(text)) {
    case "add-url":
      await addJobByUrl(urlIn(text)!);

      return;

    case "review":
      await sendReviewCards();

      return;

    case "help":
      await sendTelegram(copy.help);

      return;

    case "none":
      return;
  }
}

const truncate = (e: unknown): string => (e as Error).message.slice(NOTHING, ERROR_TRUNC);
