const URL_IN_TEXT = /https?:\/\/\S+/;

// What a plain message asks for. Matched in this order — a message carrying a
// link is an add however it is worded, and everything unrecognised is ignored
// rather than answered, because the chat is also where the bot talks to itself.
export type TextRoute = "add-url" | "review" | "help" | "none";

export function routeFor(text: string): TextRoute {
  if (/^\/?add\s+https?:\/\/\S+/i.test(text) || /^https?:\/\/\S+$/i.test(text)) {
    return "add-url";
  }

  if (text === "/review" || text === "review") {
    return "review";
  }

  if (text === "/help" || text === "help" || text === "/start") {
    return "help";
  }

  return "none";
}

export function urlIn(text: string): string | null {
  return URL_IN_TEXT.exec(text)?.[0] ?? null;
}

// A cancellation reason is any message that is not a command: the bot asked a
// question, so the next thing typed is the answer unless it is clearly not.
export function isCancelReason(text: string): boolean {
  return !text.startsWith("/");
}
