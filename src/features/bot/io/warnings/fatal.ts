import { createLogger } from "#shared/logging/logger.ts";
import { copy } from "#bot/copy.en.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";


const log = createLogger("fatal");

const ALERT_GRACE_MS = 5000;

const CRASH_EXIT_CODE = 1;

export function reportFatalErrors(alerts: Alerts): void {
  const die = async (kind: string, error: Error): Promise<never> => {
    log.error(`${kind}: ${error.stack ?? error.message}`);

    await Promise.race([
      alerts.alert("fatal", copy.crashed(error.message)),
      new Promise((resolve) => setTimeout(resolve, ALERT_GRACE_MS)),
    ]);

    process.exit(CRASH_EXIT_CODE);
  };

  process.on("uncaughtException", (error) => {
    void die("uncaught exception", error);
  });

  process.on("unhandledRejection", (reason) => {
    void die("unhandled rejection", reason instanceof Error ? reason : new Error(String(reason)));
  });
}
