import { createLogger } from "#shared/logging/logger.ts";
import { alert } from "#bot/alerts.ts";


const log = createLogger("fatal");

// How long to give the alert before quitting anyway.
const ALERT_GRACE_MS = 5000;

// Exit code the supervisor reads as "this crashed, start it again".
const CRASH_EXIT_CODE = 1;

async function die(kind: string, error: Error): Promise<never> {
  log.error(`${kind}: ${error.stack ?? error.message}`);

  await Promise.race([
    alert("fatal", `The bot crashed and is restarting:\n${error.message}\n\nIf this repeats, data/bot.log has the stack trace.`),
    new Promise((resolve) => setTimeout(resolve, ALERT_GRACE_MS)),
  ]);

  process.exit(CRASH_EXIT_CODE);
}

// Last line of defence. A library that emits an 'error' event with no listener,
// or a rejection nobody awaited, kills the process outright — before this, that
// happened silently: no line of ours in the log, and an exit the supervisor
// could not tell from a clean shutdown.
export function reportFatalErrors(): void {
  process.on("uncaughtException", (error) => {
    void die("uncaught exception", error);
  });

  process.on("unhandledRejection", (reason) => {
    void die("unhandled rejection", reason instanceof Error ? reason : new Error(String(reason)));
  });
}
