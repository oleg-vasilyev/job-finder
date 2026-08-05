import { vi } from "vitest";


type TelegramModule = typeof import("#shared/telegram/telegram-client.ts");

export class TelegramClientStub {
  public sendTelegramSpy = vi.fn<TelegramModule["sendTelegram"]>();
  public getUpdatesSpy = vi.fn<TelegramModule["getUpdates"]>();
  public answerCallbackSpy = vi.fn<TelegramModule["answerCallback"]>();
  public editMessageTextSpy = vi.fn<TelegramModule["editMessageText"]>();
  public setBotCommandsSpy = vi.fn<TelegramModule["setBotCommands"]>();

  public readonly module: TelegramModule;

  public constructor() {
    this.sendTelegramSpy.mockResolvedValue(undefined);
    this.getUpdatesSpy.mockResolvedValue({ ok: true, result: [] });
    this.answerCallbackSpy.mockResolvedValue({ ok: true });
    this.editMessageTextSpy.mockResolvedValue({ ok: true });
    this.setBotCommandsSpy.mockResolvedValue({ ok: true });

    this.module = {
      CHAT_ID: "-100777",
      sendTelegram: (text, extra) => this.sendTelegramSpy(text, extra),
      getUpdates: (offset) => this.getUpdatesSpy(offset),
      answerCallback: (callbackId, text) => this.answerCallbackSpy(callbackId, text),
      editMessageText: (chatId, messageId, text) =>
        this.editMessageTextSpy(chatId, messageId, text),
      setBotCommands: (commands) => this.setBotCommandsSpy(commands),
    };
  }

  public textSent(): string | undefined {
    return this.sendTelegramSpy.mock.calls[0]?.[0];
  }
}
