import { loadEnv } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { asNumeric, asRecord, asText } from "#shared/parsing/parsed-values.ts";
import { cappedTo } from "#shared/text/capped-text.ts";
import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";


const MESSAGE_CHARS = 4000;

const NOT_JSON_CHARS = 200;

const CALL_TIMEOUT_MS = 65000;
const POLL_TIMEOUT_S = 50;

const TELEGRAM = "https://api.telegram.org";

const env = loadEnv();
const apiRoot = env["TELEGRAM_API_ROOT"] ?? TELEGRAM;
const API = `${apiRoot}/bot${env["TELEGRAM_BOT_TOKEN"] ?? ""}`;

if (apiRoot !== TELEGRAM) {
  createLogger("telegram").warn(`talking to ${apiRoot}, not Telegram`);
}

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

export interface TelegramEnvelope<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

const envelopeIn = <T>(body: string, method: string, status: number): TelegramEnvelope<T> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new Error(
      `telegram ${method} answered HTTP ${String(status)} with no JSON: ${cappedTo(collapseWhitespace(stripTags(body)), NOT_JSON_CHARS)}`
    );
  }

  const record = asRecord(parsed);

  return {
    ok: record["ok"] === true,
    result: record["result"] as T,
    description: asText(record["description"]),
    error_code: asNumeric(record["error_code"]),
  };
};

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

  return envelopeIn<T>(await res.text(), method, res.status);
}

export function getUpdates(offset: number): Promise<TelegramEnvelope<Update[]>> {
  return callTelegram<Update[]>("getUpdates", {
    timeout: POLL_TIMEOUT_S,
    offset,
    allowed_updates: ["message", "callback_query"],
  });
}

export function answerCallback(callbackId: string, text: string): Promise<TelegramEnvelope<boolean>> {
  return callTelegram<boolean>("answerCallbackQuery", {
    callback_query_id: callbackId,
    text,
  });
}

export function editMessageText(
  chatId: number,
  messageId: number,
  text: string
): Promise<TelegramEnvelope<TelegramMessage>> {
  return callTelegram<TelegramMessage>("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: cappedTo(text, MESSAGE_CHARS),
    disable_web_page_preview: true,
  });
}

export function setBotCommands(
  commands: Array<{ command: string; description: string }>
): Promise<TelegramEnvelope<boolean>> {
  return callTelegram<boolean>("setMyCommands", { commands });
}

export async function sendTelegram(text: string, extra?: ReplyMarkup): Promise<void> {
  const data = await callTelegram<TelegramMessage>("sendMessage", {
    chat_id: CHAT_ID,
    text: cappedTo(text, MESSAGE_CHARS),
    disable_web_page_preview: true,
    ...(extra?.reply_markup ? { reply_markup: extra.reply_markup } : {}),
  });
  if (!data.ok) {
    throw new Error(`telegram sendMessage failed: ${JSON.stringify(data)}`);
  }
}
