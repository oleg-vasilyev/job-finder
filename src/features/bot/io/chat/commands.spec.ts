import { beforeEach, describe, expect, it, vi } from "vitest";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";


const telegram = new TelegramClientStub();

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

const { registerCommands } = await import("#bot/io/chat/commands.ts");

const registered = (): Array<{ command: string; description: string }> =>
  telegram.setBotCommandsSpy.mock.calls[0]?.[0] ?? [];

describe("registerCommands()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should offer the three commands the help text describes", async () => {
    await registerCommands();

    expect(registered().map((entry) => entry.command)).toEqual(["add", "review", "help"]);
  });

  it("should describe every command, since Telegram shows the description", async () => {
    await registerCommands();

    expect(registered().every((entry) => entry.description.length > 0)).toBe(true);
  });

  it("should register the menu once", async () => {
    await registerCommands();

    expect(telegram.setBotCommandsSpy).toHaveBeenCalledTimes(1);
  });
});
