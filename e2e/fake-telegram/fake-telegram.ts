import {
  captionsOf,
  emptyLog,
  messageOffering,
  messagesIn,
  messageWithId,
  withEdit,
  withMessage,
  type ButtonRows,
  type ChatLog,
  type ChatMessage,
} from "./chat-log.ts";
import { createUpdateQueue, type UpdateQueue } from "./update-queue.ts";

// The fake records; it never decides. It stores what the bot sent, answers
// questions about it, and refuses everything the real Bot API refuses — a bot
// that grows past a limit has to fail here, or it passes here and fails in a
// real chat.

const BOT_ID = 424242;

const CHAT_ID = -100777;

const OPERATOR = { id: 777, first_name: "Oleg" };

const LONGEST_POLL_MS = 500;

const LONGEST_TEXT = 4096;

const LONGEST_CALLBACK_DATA = 64;

const BAD_REQUEST = 400;

const MS_PER_SECOND = 1000;

const NOTHING = 0;

export interface PublishedCommand {
  readonly command: string;
  readonly description: string;
}

export type ApiResult =
  | { readonly ok: true; readonly result: unknown }
  | { readonly ok: false; readonly error_code: number; readonly description: string };

export interface FakeTelegram {
  call(method: string, payload: Record<string, unknown>): Promise<ApiResult>;
  say(text: string): void;
  tap(messageId: number, data: string): void;
  beginScenario(): void;
  messages(): ChatMessage[];
  messageOffering(caption: string): ChatMessage | undefined;
  answers(): readonly string[];
  // Which parse_mode each message carried. The bot sets none, and a scenario
  // asserting that a title reaches the chat verbatim is only saying anything
  // while that stays true — the fake cannot render HTML, so it would go on
  // recording the raw text long after real Telegram started interpreting it.
  parseModes(): readonly string[];
  commands(): readonly PublishedCommand[];
  pendingUpdates(): number;
  polling(): boolean;
  polls(): number;
}

const botInfo = { id: BOT_ID, is_bot: true, first_name: "JobFinder", username: "job_finder_e2e" };

const chat = { id: CHAT_ID, type: "private" };

const asObject = (value: unknown): Record<string, unknown> =>
  typeof value === "string"
    ? (JSON.parse(value) as Record<string, unknown>)
    : ((value ?? {}) as Record<string, unknown>);

const buttonRowsOf = (replyMarkup: unknown): ButtonRows => {
  const rows = asObject(replyMarkup)["inline_keyboard"];

  if (!Array.isArray(rows)) {
    return [];
  }

  return rows.map((row: unknown) =>
    (row as Record<string, string>[]).map((button) => ({
      text: button["text"] ?? "",
      data: button["callback_data"] ?? "",
      url: button["url"] ?? "",
    }))
  );
};

const nowSeconds = (): number => Math.floor(Date.now() / MS_PER_SECOND);

const good = (result: unknown): ApiResult => ({ ok: true, result });

const refused = (description: string): ApiResult => ({
  ok: false,
  error_code: BAD_REQUEST,
  description: `Bad Request: ${description}`,
});

const sameKeyboard = (before: ButtonRows, after: ButtonRows): boolean =>
  JSON.stringify(before) === JSON.stringify(after);

const overBudget = (buttons: ButtonRows): boolean =>
  buttons.some((row) =>
    row.some((button) => Buffer.byteLength(button.data) > LONGEST_CALLBACK_DATA)
  );

const tooBig = (text: string, buttons: ButtonRows): ApiResult | null => {
  if ([...text].length > LONGEST_TEXT) {
    return refused("message is too long");
  }

  return overBudget(buttons) ? refused("BUTTON_DATA_INVALID") : null;
};

export const createFakeTelegram = (): FakeTelegram => {
  const updates: UpdateQueue = createUpdateQueue();

  let log: ChatLog = emptyLog;
  let answered: readonly string[] = [];
  let commands: readonly PublishedCommand[] = [];
  let scenario = NOTHING;
  let parseModes: readonly string[] = [];
  let everPolled = false;
  let pollCount = NOTHING;

  const post = (text: string, buttons: ButtonRows): Record<string, unknown> => {
    log = withMessage(log, { scenario, author: botInfo.first_name, fromBot: true, text, buttons });

    return { message_id: log[log.length - 1]?.messageId ?? NOTHING, date: nowSeconds(), chat, text };
  };

  const call = async (method: string, payload: Record<string, unknown>): Promise<ApiResult> => {
    switch (method) {
      case "getUpdates":
        everPolled = true;
        pollCount += 1;

        return good(await updates.take(LONGEST_POLL_MS));

      case "setMyCommands":
        commands = payload["commands"] as readonly PublishedCommand[];

        return good(true);

      case "sendMessage": {
        parseModes = [...parseModes, String(payload["parse_mode"] ?? "")];

        const text = String(payload["text"]);
        const buttons = buttonRowsOf(payload["reply_markup"]);

        return tooBig(text, buttons) ?? good(post(text, buttons));
      }

      case "editMessageText": {
        const messageId = Number(payload["message_id"]);
        const target = messageWithId(log, messageId);
        const text = String(payload["text"]);
        const buttons = buttonRowsOf(payload["reply_markup"]);

        if (target === undefined) {
          return refused("message to edit not found");
        }

        const refusal = tooBig(text, buttons);
        if (refusal !== null) {
          return refusal;
        }

        if (target.text === text && sameKeyboard(target.buttons, buttons)) {
          return refused("message is not modified");
        }

        log = withEdit(log, messageId, text, buttons);

        return good(true);
      }

      case "answerCallbackQuery":
        answered = [...answered, String(payload["text"] ?? "")];

        return good(true);

      default:
        return good(true);
    }
  };

  return {
    call,

    say: (text) => {
      log = withMessage(log, { scenario, author: OPERATOR.first_name, fromBot: false, text });

      updates.push({
        message: {
          message_id: log[log.length - 1]?.messageId ?? NOTHING,
          date: nowSeconds(),
          chat,
          from: { ...OPERATOR, is_bot: false },
          text,
        },
      });
    },

    tap: (messageId, data) => {
      updates.push({
        callback_query: {
          id: `tap-${String(Date.now())}`,
          from: { ...OPERATOR, is_bot: false },
          chat_instance: "e2e",
          data,
          message: {
            message_id: messageId,
            date: nowSeconds(),
            chat,
            from: { ...botInfo },
            text: messageWithId(log, messageId)?.text ?? "",
          },
        },
      });
    },

    beginScenario: () => {
      scenario += 1;
      answered = [];
      parseModes = [];
      everPolled = false;
      pollCount = NOTHING;
    },

    messages: () => messagesIn(log, scenario),

    messageOffering: (caption) => messageOffering(log, scenario, caption),

    answers: () => answered,

    parseModes: () => parseModes,

    commands: () => commands,

    pendingUpdates: () => updates.pending(),

    polling: () => everPolled,

    polls: () => pollCount,
  };
};

export { captionsOf };
