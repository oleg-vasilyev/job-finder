import { asNumeric, asRecord, asWritten } from "#shared/parsing/parsed-values.ts";
import { Reach } from "#setup/domain/setup-states.ts";


export type BotIdentity =
  | { reach: typeof Reach.Accepted; username: string }
  | { reach: typeof Reach.Rejected }
  | { reach: typeof Reach.Unreachable };

async function telegramCall(token: string, method: string): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`);

  return asRecord(await response.json());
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

  return { reach: Reach.Accepted, username: asWritten(asRecord(me["result"])["username"]) };
}

export async function lastChatId(token: string): Promise<string | null> {
  const updates = await telegramCall(token, "getUpdates");
  const listed = Array.isArray(updates["result"]) ? updates["result"] : [];
  const chatIds = listed
    .map((update) => asNumeric(asRecord(asRecord(asRecord(update)["message"])["chat"])["id"]))
    .filter((chatId) => chatId !== undefined);
  const found = chatIds.at(-1);

  return found === undefined ? null : String(found);
}
