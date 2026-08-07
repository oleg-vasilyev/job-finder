import { COMMAND_PREFIX, Command, TextRoute, slash } from "#bot/domain/bot-states.ts";


const URL_IN_TEXT = /https?:\/\/\S+/i;

const SLASHED_ADD = /^\/add\b/i;

const asksFor = (text: string, command: Command): boolean =>
  text === slash(command) || text === command;


export function routeFor(text: string): TextRoute {
  if (/^\/?add\s+https?:\/\/\S+/i.test(text) || /^https?:\/\/\S+$/i.test(text)) {
    return TextRoute.AddUrl;
  }

  if (SLASHED_ADD.test(text) || asksFor(text, Command.Add)) {
    return TextRoute.AddWithoutUrl;
  }

  if (asksFor(text, Command.Review)) {
    return TextRoute.Review;
  }

  if (asksFor(text, Command.Help) || text === slash(Command.Start)) {
    return TextRoute.Help;
  }

  return TextRoute.None;
}

export function urlIn(text: string): string | null {
  return URL_IN_TEXT.exec(text)?.[0] ?? null;
}

export function isCancelReason(text: string): boolean {
  return !text.startsWith(COMMAND_PREFIX);
}
