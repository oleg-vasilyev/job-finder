import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { boardUrl } from "#shared/trello/trello-client.ts";
import { buildRunDigest, type RunSummary } from "#digest/render/run-digest.ts";


const log = createLogger("digest");

const NOTHING = 0;

// Report one radar pass to Telegram. Nothing new on the board → nothing to send.
export async function sendRunDigest(summary: RunSummary): Promise<void> {
  if (summary.packaged > NOTHING) {
    log.info(`${summary.packaged} packages prepared`);
  }

  if (summary.boarded.length === NOTHING) {
    log.info("nothing new for the board — no digest sent");

    return;
  }

  await sendTelegram(buildRunDigest(summary, config.thresholds.prepare, boardUrl));
  log.info("digest sent to telegram");
}

export type { RunSummary };
