import { createLogger } from "#shared/logging/logger.ts";
import { createBot } from "#bot/bot-feature.ts";


const log = createLogger("listener");

const scheduler = await createBot().start();

log.info("started");

while (true) {
  await scheduler.pollOnce();
  await scheduler.runDueChecks();
}
