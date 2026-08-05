export interface InlineButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export type InlineKeyboard = InlineButton[][];
