import { setBotCommands } from "#shared/telegram/telegram-client.ts";
import { Command } from "#bot/domain/bot-states.ts";
import { copy } from "#bot/copy.en.ts";


const BOT_COMMANDS = [
  { command: Command.Add, description: copy.commandAdd },
  { command: Command.Review, description: copy.commandReview },
  { command: Command.Help, description: copy.commandHelp },
];

export async function registerCommands(): Promise<void> {
  await setBotCommands(BOT_COMMANDS);
}
