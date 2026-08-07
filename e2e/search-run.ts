import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { environmentFor, type BotOptions } from "./bot-process.ts";

// One search, the way the scheduler starts one: `src/run.ts` as its own process,
// against the same world the listener is running in.
//
// It is deliberately not triggered through the chat. There is no command for it —
// the bot starts a run on a two-hour timer — so spawning the entry point is what
// the product actually does, and waiting for it to exit is what makes the whole
// pipeline one step a scenario can assert after.
//
// It must be spawned ASYNCHRONOUSLY, and that is not a preference. The fake
// server runs inside this same Vitest process, so a `spawnSync` blocks the event
// loop that is supposed to answer the run's requests: the pipeline asks four job
// boards for postings, nothing can reply, every request times out and the run is
// eventually killed having collected nothing. It looked like sixteen broken
// assertions and was one blocked thread.

const projectRoot = resolve(import.meta.dirname, "..");

const ENTRY = resolve(projectRoot, "src", "run.ts");

const SEARCH_TIMEOUT_MS = 120000;

const KILLED = "killed";

export interface SearchRun {
  readonly status: number;
  readonly output: string;
}

export const runSearch = (options: BotOptions): Promise<SearchRun> =>
  new Promise((finished, failed) => {
    const child = spawn(process.execPath, [ENTRY], {
      cwd: projectRoot,
      stdio: ["ignore", "pipe", "pipe"],
      env: environmentFor(options),
    });

    const lines: string[] = [];
    for (const stream of [child.stdout, child.stderr]) {
      stream?.on("data", (chunk: Buffer) => lines.push(chunk.toString("utf8")));
    }

    const giveUp = setTimeout(() => {
      child.kill("SIGKILL");
      failed(new Error(`the search ran past ${String(SEARCH_TIMEOUT_MS)}ms\n${lines.join("")}`));
    }, SEARCH_TIMEOUT_MS);

    child.once("error", (error) => {
      clearTimeout(giveUp);
      failed(error);
    });

    child.once("exit", (status, signal) => {
      clearTimeout(giveUp);
      finished({
        status: signal === null ? (status ?? Number.NaN) : Number.NaN,
        output: signal === null ? lines.join("") : `${lines.join("")}\n${KILLED} by ${signal}`,
      });
    });
  });
