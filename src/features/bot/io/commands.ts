import { setBotCommands } from "#shared/telegram/telegram-client.ts";
import { copy } from "#bot/copy.en.ts";


// The slash-command menu Telegram shows after the user types "/".
const BOT_COMMANDS = [
  { command: "add", description: copy.commandAdd },
  { command: "review", description: copy.commandReview },
  { command: "help", description: copy.commandHelp },
];

export async function registerCommands(): Promise<void> {
  await setBotCommands(BOT_COMMANDS);
}
