import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { copy } from "#bot/copy.en.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";


const log = createLogger("pipeline-run");

const CLEAN_EXIT = 0;

export interface PipelineRunner {
  isRunning(): boolean;
  start(): void;
}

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
