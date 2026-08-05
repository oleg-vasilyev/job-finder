import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { copy } from "#bot/copy.en.ts";
import type { Alerts } from "#bot/io/alerts.ts";


const log = createLogger("pipeline-run");

const CLEAN_EXIT = 0;

export interface PipelineRunner {
  isRunning(): boolean;
  start(): void;
}

// The pipeline takes minutes (LLM scoring), so it runs as its own process:
// running it inline would freeze the Telegram poll loop and the buttons in the
// chat would look dead for the duration.
export function createPipelineRunner(alerts: Alerts): PipelineRunner {
  const entry = resolve(rootDir, "src", "run.ts");
  let current: ChildProcess | undefined;

  const isRunning = (): boolean =>
    current !== undefined && current.exitCode === null && current.signalCode === null;

  return {
    isRunning,

    start(): void {
      if (isRunning()) {
        log.warn("previous run still going, skipping this one");

        return;
      }

      const child = spawn(process.execPath, [entry], { cwd: rootDir, stdio: "inherit" });
      current = child;

      log.info(`started (pid ${child.pid})`);

      child.on("exit", (code, signal) => {
        if (code === CLEAN_EXIT) {
          log.info("finished");

          return;
        }

        log.error(`exited with ${signal ?? code}`);

        // A search that dies takes its own log with it into data/bot.log, where
        // nobody looks until something is already wrong. Say it out loud.
        void alerts.alert(
          "pipeline-run",
          copy.pipelineStopped(signal ?? copy.pipelineExitCode(String(code)))
        );
      });

      child.on("error", (e) => {
        log.error(`could not start — ${e.message}`);
        void alerts.alert("pipeline-start", copy.pipelineCouldNotStart(e.message));
      });
    },
  };
}
