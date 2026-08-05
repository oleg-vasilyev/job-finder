const URL_IN_TEXT = /https?:\/\/\S+/;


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

export function isCancelReason(text: string): boolean {
  return !text.startsWith("/");
}
