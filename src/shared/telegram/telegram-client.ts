import { loadEnv } from "#shared/config/env.ts";


// Telegram caps a message at 4096 chars; stay safely under it.
const TG_TEXT_LIMIT = 4000;

// HTTP timeout for a call, and how long getUpdates holds the long-poll open.
const CALL_TIMEOUT_MS = 65000;
const POLL_TIMEOUT_S = 50;

const env = loadEnv();
const API = `https://api.telegram.org/bot${env["TELEGRAM_BOT_TOKEN"] ?? ""}`;

export const CHAT_ID = env["TELEGRAM_CHAT_ID"] ?? "";

export interface TelegramMessage {
  message_id: number;
  chat: { id: number };
  text?: string;
}

export interface CallbackQuery {
  id: string;
  data?: string;
  message?: TelegramMessage;
}

export interface Update {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: CallbackQuery;
}

export interface ReplyMarkup {
  reply_markup?: unknown;
}

// Every Bot API method answers in this envelope. A refusal *resolves* with
// ok:false rather than throwing, so a caller that ignores `ok` sees success.
export interface TelegramEnvelope<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

// Low-level Telegram Bot API call. Returns the parsed JSON envelope as-is.
// Nothing here retries: a failed long-poll must not be repeated behind the
// caller's back, and the listener already backs off. See PLAN.md.
async function callTelegram<T>(
  method: string,
  payload: Record<string, unknown>
): Promise<TelegramEnvelope<T>> {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });

  return (await res.json()) as TelegramEnvelope<T>;
}

// Long-poll for the next batch of updates after `offset`.
export function getUpdates(offset: number): Promise<TelegramEnvelope<Update[]>> {
  return callTelegram<Update[]>("getUpdates", {
    timeout: POLL_TIMEOUT_S,
    offset,
    allowed_updates: ["message", "callback_query"],
  });
}

// Acknowledge a button press (the brief toast the user sees).
export function answerCallback(callbackId: string, text: string): Promise<TelegramEnvelope<boolean>> {
  return callTelegram<boolean>("answerCallbackQuery", {
    callback_query_id: callbackId,
    text,
  });
}

// Replace a message's text and drop its inline buttons (so they can't be re-clicked).
export function editMessageText(
  chatId: number,
  messageId: number,
  text: string
): Promise<TelegramEnvelope<TelegramMessage>> {
  return callTelegram<TelegramMessage>("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: text.slice(0, TG_TEXT_LIMIT),
    disable_web_page_preview: true,
  });
}

// Register the bot's slash-command menu.
export function setBotCommands(
  commands: Array<{ command: string; description: string }>
): Promise<TelegramEnvelope<boolean>> {
  return callTelegram<boolean>("setMyCommands", { commands });
}

// Send a message to the configured chat, optionally with an inline keyboard.
export async function sendTelegram(text: string, extra?: ReplyMarkup): Promise<void> {
  const data = await callTelegram<TelegramMessage>("sendMessage", {
    chat_id: CHAT_ID,
    text: text.slice(0, TG_TEXT_LIMIT),
    disable_web_page_preview: true,
    ...(extra?.reply_markup ? { reply_markup: extra.reply_markup } : {}),
  });
  if (!data.ok) {
    throw new Error(`telegram sendMessage failed: ${JSON.stringify(data)}`);
  }
}
