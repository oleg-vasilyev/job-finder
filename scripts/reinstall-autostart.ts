// Re-registers how the bot starts itself — the way to switch its console
// window on or off later, without going through the whole setup wizard.
// Run: npm run tools -- autostart
import { autostart, autostartSupported } from "../src/features/setup/autostart/index.ts";
import { say } from "../src/features/setup/ui.ts";


if (!autostartSupported) {
  say(`No autostart for ${process.platform} — start the bot with \`npm start\`.`);
  process.exit(1);
}

await autostart.install();

say(`Registered with ${autostart.mechanism}.`);
