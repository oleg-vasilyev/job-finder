import { autostart, autostartSupported } from "#setup/autostart/index.ts";
import { say } from "#setup/io/console.ts";


if (!autostartSupported) {
  say(`No autostart for ${process.platform} — start the bot with \`npm start\`.`);
  process.exit(1);
}

await autostart.install();

say(`Registered with ${autostart.mechanism}.`);
