import { Reach } from "#setup/domain/setup-states.ts";


export type BotIdentity =
  | { reach: typeof Reach.Accepted; username: string }
  | { reach: typeof Reach.Rejected }
  | { reach: typeof Reach.Unreachable };

async function telegramCall(token: string, method: string): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`);

  return (await response.json()) as Record<string, unknown>;
}

export async function botUsername(token: string): Promise<BotIdentity> {
  let me: Record<string, unknown>;
  try {
    me = await telegramCall(token, "getMe");
  } catch {
    return { reach: Reach.Unreachable };
  }

  if (!me["ok"]) {
    return { reach: Reach.Rejected };
  }

  return { reach: Reach.Accepted, username: (me["result"] as { username: string }).username };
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
