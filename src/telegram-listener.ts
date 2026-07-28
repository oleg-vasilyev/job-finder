import { createLogger } from "./shared/logger.ts";
import { registerCommands } from "./features/bot/commands.ts";
import { pollAndDispatch, runDueChecks } from "./features/bot/dispatch.ts";
import { reportFatalErrors } from "./features/bot/fatal.ts";


const log = createLogger("listener");

reportFatalErrors();

await registerCommands();
log.info("started");

// Poll Telegram, dispatch each update, then run any background checks that are due.
while (true) {
  await pollAndDispatch();
  await runDueChecks();
}
