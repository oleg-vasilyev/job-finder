import { spawn, type ChildProcess } from "node:child_process";
import { delimiter, resolve } from "node:path";
import { DATABASE_IN_HOME } from "./scratch-home.ts";

// The real listener, started the way the scheduled task starts it, with every
// outside world pointed at the world's own port. GMAIL_* is left unset on
// purpose: the mail check then logs "skipping" and never opens a socket.
//
// Two of those worlds are subprocesses rather than sockets, and each is reached
// its own way. Claude is looked up on PATH, so the scenario's shim goes first on
// it. Chrome is named by an absolute path in settings.yaml, so the scratch home's
// settings name the shim outright.

const projectRoot = resolve(import.meta.dirname, "..");

const ENTRY = resolve(projectRoot, "src", "telegram-listener.ts");

const FAKE_TOKEN = "424242:AAH-nothing-here-reaches-telegram";

const STOP_GRACE_MS = 3000;

export interface BotOptions {
  readonly origin: string;
  readonly home: string;
  readonly binDir: string;
  readonly logLevel: string;
  readonly echo: boolean;
}

export interface BotProcess {
  stop(): Promise<void>;
  output(): string;
  alive(): boolean;
}

const collect = (child: ChildProcess, echo: boolean, lines: string[]): void => {
  for (const stream of [child.stdout, child.stderr]) {
    stream?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      lines.push(text);

      if (echo) {
        process.stdout.write(
          text
            .split("\n")
            .filter((line) => line.trim() !== "")
            .map((line) => `  bot │ ${line}\n`)
            .join("")
        );
      }
    });
  }
};

// Both entry points — the listener and one pipeline run — see the same world, so
// the environment is built once here and `search-run.ts` borrows it.
export const environmentFor = (options: BotOptions): Record<string, string> => ({
  ...process.env,
  TELEGRAM_BOT_TOKEN: FAKE_TOKEN,
  TELEGRAM_CHAT_ID: "-100777",
  TELEGRAM_API_ROOT: options.origin,
  TRELLO_API_ROOT: `${options.origin}/trello`,
  TRELLO_API_KEY: "e2e-key",
  TRELLO_TOKEN: "e2e-token",
  TRELLO_BOARD_ID: "e2e-board",
  JOB_BOARDS_API_ROOT: `${options.origin}/boards`,
  JOB_FINDER_HOME: options.home,
  DB_PATH: DATABASE_IN_HOME,
  PATH: `${options.binDir}${delimiter}${process.env["PATH"] ?? ""}`,
  LOG_LEVEL: options.logLevel,
  GMAIL_USER: "",
  GMAIL_APP_PASSWORD: "",
});

export const startBot = (options: BotOptions): BotProcess => {
  const lines: string[] = [];

  const child = spawn(process.execPath, [ENTRY], {
    cwd: projectRoot,
    stdio: ["ignore", "pipe", "pipe"],
    env: environmentFor(options),
  });

  let running = true;
  child.once("exit", () => {
    running = false;
  });

  collect(child, options.echo, lines);

  return {
    // A listener that outlives its scenario goes on taking updates meant for the
    // next one, and the failure it causes looks like a bot that answered nothing.
    // So the stop escalates rather than hoping, and says so if the process is
    // still there afterwards.
    stop: async () => {
      if (!running) {
        return;
      }

      const gone = (signal: NodeJS.Signals): Promise<boolean> =>
        new Promise((done) => {
          const timer = setTimeout(() => {
            done(false);
          }, STOP_GRACE_MS);

          child.once("exit", () => {
            clearTimeout(timer);
            done(true);
          });

          child.kill(signal);
        });

      if (await gone("SIGTERM")) {
        return;
      }

      if (!(await gone("SIGKILL"))) {
        throw new Error(`the bot (pid ${String(child.pid)}) would not stop`);
      }
    },

    output: () => lines.join(""),

    alive: () => running,
  };
};
