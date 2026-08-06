import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { RunExit } from "#shared/pipeline/run-exit.ts";
import { copy } from "#bot/copy.en.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";


const log = createLogger("pipeline-run");

const endingOf = (code: number | null, signal: NodeJS.Signals | null): string =>
  code === RunExit.StageFailed
    ? copy.pipelineHadFailures
    : copy.pipelineStopped(signal ?? copy.pipelineExitCode(String(code)));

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
        if (code === RunExit.Clean) {
          log.info("finished");

          return;
        }

        log.error(`exited with ${signal ?? code}`);

        void alerts.alert("pipeline-run", endingOf(code, signal));
      });

      child.on("error", (e) => {
        log.error(`could not start — ${e.message}`);
        void alerts.alert("pipeline-start", copy.pipelineCouldNotStart(e.message));
      });
    },
  };
}
