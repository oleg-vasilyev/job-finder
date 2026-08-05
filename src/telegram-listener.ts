import { createLogger } from "#shared/logging/logger.ts";
import { registerCommands } from "#bot/commands.ts";
import { pollAndDispatch, runDueChecks } from "#bot/dispatch.ts";
import { reportFatalErrors } from "#bot/fatal.ts";


const log = createLogger("listener");

reportFatalErrors();

await registerCommands();
log.info("started");

// Poll Telegram, dispatch each update, then run any background checks that are due.
while (true) {
  await pollAndDispatch();
  await runDueChecks();
}
