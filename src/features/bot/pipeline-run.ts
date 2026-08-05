import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { alert } from "#bot/alerts.ts";


const log = createLogger("pipeline-run");

const PIPELINE_ENTRY = resolve(rootDir, "src", "run.ts");

let current: ChildProcess | undefined;

export function isPipelineRunning(): boolean {
  return current !== undefined && current.exitCode === null && current.signalCode === null;
}

// The pipeline takes minutes (LLM scoring), so it runs as its own process:
// running it inline would freeze the Telegram poll loop and the buttons in the
// chat would look dead for the duration.
export function startPipelineRun(): void {
  if (isPipelineRunning()) {
    log.warn("previous run still going, skipping this one");
    return;
  }

  const child = spawn(process.execPath, [PIPELINE_ENTRY], { cwd: rootDir, stdio: "inherit" });
  current = child;

  log.info(`started (pid ${child.pid})`);

  child.on("exit", (code, signal) => {
    if (code === 0) {
      log.info("finished");
      return;
    }

    log.error(`exited with ${signal ?? code}`);

    // A search that dies takes its own log with it into data/bot.log, where
    // nobody looks until something is already wrong. Say it out loud instead.
    void alert(
      "pipeline-run",
      `The job search stopped early (${signal ?? `exit code ${code}`}).\n\nIt will try again in two hours. If this keeps happening, data/bot.log has the detail.`
    );
  });

  child.on("error", (e) => {
    log.error(`could not start — ${e.message}`);
    void alert("pipeline-start", `The job search could not start:\n${e.message}`);
  });
}
