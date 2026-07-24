import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { loadEnv } from "../shared/env.ts";


// Telegram caps a message at 4096 chars and a caption at 1024; stay under both.
const TG_TEXT_LIMIT = 4000;
const CAPTION_LIMIT = 1000;

const env = loadEnv();

export async function sendTelegramPhoto(
  photoPath: string,
  caption: string,
  extra?: { reply_markup?: unknown }
): Promise<void> {
  const form = new FormData();
  form.append("chat_id", env.TELEGRAM_CHAT_ID);
  form.append("caption", caption.slice(0, CAPTION_LIMIT));
  if (extra?.reply_markup) {
    form.append("reply_markup", JSON.stringify(extra.reply_markup));
  }

  form.append("photo", new Blob([readFileSync(photoPath)], { type: "image/png" }), basename(photoPath));
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendPhoto`, {
    method: "POST",
    body: form,
  });
  const data = (await res.json()) as { ok: boolean };
  if (!data.ok) {
    throw new Error(`telegram sendPhoto failed: ${JSON.stringify(data)}`);
  }
}

export async function sendTelegram(
  text: string,
  extra?: { reply_markup?: unknown }
): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: text.slice(0, TG_TEXT_LIMIT),
      disable_web_page_preview: true,
      ...(extra?.reply_markup ? { reply_markup: extra.reply_markup } : {}),
    }),
  });
  const data = (await res.json()) as { ok: boolean };
  if (!data.ok) {
    throw new Error(`telegram sendMessage failed: ${JSON.stringify(data)}`);
  }
}
