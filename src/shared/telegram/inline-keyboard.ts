// A row of inline buttons under a message. A button either opens a URL or calls
// back — never both, which is why each field is optional rather than a union
// the Bot API would not recognise.
export interface InlineButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export type InlineKeyboard = InlineButton[][];
