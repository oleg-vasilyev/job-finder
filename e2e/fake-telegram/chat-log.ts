// The chat as Telegram would show it: messages in order, each carrying whatever
// keyboard was attached, and remembering that it was edited. Nothing here knows
// what a job is — the log records, the scenario decides.

// A button carries either callback_data or a url, never both — and a scenario
// wants to assert about each: that a tap reaches the bot, and that a link points
// where the message claims.
export interface Button {
  readonly text: string;
  readonly data: string;
  readonly url: string;
}

export type ButtonRows = readonly (readonly Button[])[];

export interface ChatMessage {
  readonly messageId: number;
  readonly scenario: number;
  readonly author: string;
  readonly fromBot: boolean;
  readonly text: string;
  readonly buttons: ButtonRows;
  readonly edits: number;
}

export type ChatLog = readonly ChatMessage[];

const FIRST_MESSAGE_ID = 1000;

const NOTHING = 0;

export const emptyLog: ChatLog = [];

export interface Posted {
  readonly scenario: number;
  readonly author: string;
  readonly fromBot: boolean;
  readonly text: string;
  readonly buttons?: ButtonRows;
}

export const withMessage = (log: ChatLog, posted: Posted): ChatLog => [
  ...log,
  {
    messageId: FIRST_MESSAGE_ID + log.length,
    scenario: posted.scenario,
    author: posted.author,
    fromBot: posted.fromBot,
    text: posted.text,
    buttons: posted.buttons ?? [],
    edits: NOTHING,
  },
];

export const messageWithId = (log: ChatLog, messageId: number): ChatMessage | undefined =>
  log.find((message) => message.messageId === messageId);

export const withEdit = (
  log: ChatLog,
  messageId: number,
  text: string,
  buttons: ButtonRows
): ChatLog =>
  log.map((message) =>
    message.messageId === messageId
      ? { ...message, text, buttons, edits: message.edits + 1 }
      : message
  );

export const messagesIn = (log: ChatLog, scenario: number): ChatMessage[] =>
  log.filter((message) => message.scenario === scenario);

export const captionsOf = (message: ChatMessage | undefined): string[] =>
  (message?.buttons ?? []).flatMap((row) => row.map((button) => button.text));

// The bot sends one message per job rather than editing one card, so "the card"
// is ambiguous here in a way it is not in FoolProof. A scenario asks for the
// message carrying a given caption instead.
export const messageOffering = (
  log: ChatLog,
  scenario: number,
  caption: string
): ChatMessage | undefined =>
  [...messagesIn(log, scenario)]
    .reverse()
    .find((message) => captionsOf(message).includes(caption));
