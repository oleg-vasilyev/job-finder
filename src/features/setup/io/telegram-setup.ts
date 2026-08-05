// The wizard talks to Telegram before .env is complete, so it cannot use the
// shared client — that one reads its token at import time. These two calls are
// the whole conversation: prove the token works, then learn the chat id.
async function telegramCall(token: string, method: string): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`);

  return (await response.json()) as Record<string, unknown>;
}

export async function botUsername(token: string): Promise<string | null> {
  const me = await telegramCall(token, "getMe");
  if (!me["ok"]) {
    return null;
  }

  return (me["result"] as { username: string }).username;
}

// The chat id cannot be asked for — it only appears once the user has written
// to the bot, in the update that message produced.
export async function lastChatId(token: string): Promise<string | null> {
  const updates = (await telegramCall(token, "getUpdates")) as {
    result?: Array<{ message?: { chat: { id: number } } }>;
  };
  const chatIds = (updates.result ?? [])
    .map((update) => update.message?.chat.id)
    .filter((chatId) => chatId !== undefined);
  const found = chatIds.at(-1);

  return found === undefined ? null : String(found);
}
