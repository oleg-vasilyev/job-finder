import { createLogger } from "#shared/logging/logger.ts";
import { createBot } from "#bot/bot-feature.ts";


const log = createLogger("listener");

const scheduler = await createBot().start();

log.info("started");

// Poll Telegram, dispatch each update, then run any background checks that are due.
while (true) {
  await scheduler.pollOnce();
  await scheduler.runDueChecks();
}
