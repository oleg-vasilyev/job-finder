import { answerCallback, CHAT_ID, sendTelegram } from "#shared/telegram/telegram-client.ts";
import { decodeCallbackData } from "#shared/telegram/callback-data.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { copy } from "#bot/copy.en.ts";
import { TextRoute } from "#bot/domain/bot-states.ts";
import { ERROR_CHARS_IN_CHAT } from "#bot/domain/chat-error-cap.ts";
import { isCancelReason, routeFor, urlIn } from "#bot/domain/text-route.ts";
import { addJobByUrl, cancelWithReason, sendReviewCards } from "#bot/io/chat/flows.ts";
import type { CallbackHandler } from "#bot/io/chat/callbacks.ts";
import type { PendingCancel } from "#bot/io/chat/pending-cancel.ts";
import type { CallbackQuery, Update } from "#shared/telegram/telegram-client.ts";


const NOTHING = 0;

export interface Dispatcher {
  handle(update: Update): Promise<void>;
}

export function createDispatcher(
  pendingCancel: PendingCancel,
  actions: Record<string, CallbackHandler>
): Dispatcher {
  const handleText = async (rawText: string): Promise<void> => {
    const text = rawText.trim();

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

async function addTheUrlIn(text: string): Promise<void> {
  const url = urlIn(text);
  if (url !== null) {
    await addJobByUrl(url);
  }
}

async function runRoute(text: string): Promise<void> {
  switch (routeFor(text)) {
    case TextRoute.AddUrl:
      await addTheUrlIn(text);

      return;

    case TextRoute.AddWithoutUrl:
      await sendTelegram(copy.addNeedsUrl);

      return;

    case TextRoute.Review:
      await sendReviewCards();

      return;

    case TextRoute.Help:
      await sendTelegram(copy.help);

      return;

    case TextRoute.None:
      return;
  }
}

const truncate = (e: unknown): string => (e as Error).message.slice(NOTHING, ERROR_CHARS_IN_CHAT);
