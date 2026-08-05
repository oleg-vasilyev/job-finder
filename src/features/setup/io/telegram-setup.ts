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
