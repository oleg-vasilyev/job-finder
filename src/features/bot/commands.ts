import { setBotCommands } from "#shared/telegram/telegram-client.ts";


// The slash-command menu Telegram shows after the user types "/".
export const BOT_COMMANDS = [
  { command: "add", description: "Add a job by URL" },
  { command: "review", description: "Cards awaiting review (Approve / Decline)" },
  { command: "help", description: "Show commands" },
];

export const HELP_TEXT = [
  "Commands:",
  "/add <url> — add a job manually (or just send a link)",
  "/review — show cards awaiting review, with Approve / Decline buttons",
  "/help — this message",
  "",
  "Approve → builds the package and sends it here to apply.",
  "On the approval card: ✅ Applied, or 🚫 Cancel (I'll ask for a reason).",
].join("\n");

export async function registerCommands(): Promise<void> {
  await setBotCommands(BOT_COMMANDS);
}
