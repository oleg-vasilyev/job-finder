import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { startWatchServer } from "./watch/watch-server.ts";

// `npm run e2e:watch` — the same scenarios, paced so a person can read them, with
// the chat and the board in a browser tab.
//
// The server starts *before* the run and outlives it. That is the whole point: the
// interesting moment is usually the last one, and a page served from inside the
// run goes blank exactly then.

const WATCH_PORT = 8130;

// How long the run pauses after each verb so a person can read the change.
// Overridable, because how fast that is depends on who is watching.
const PACE_MS = process.env["E2E_PACE_MS"] ?? "900";

const VITEST = resolve(import.meta.dirname, "..", "node_modules", "vitest", "vitest.mjs");

const CONFIG = resolve(import.meta.dirname, "vitest.e2e.config.ts");

const PORT_TAKEN = 1;

const url = `http://127.0.0.1:${String(WATCH_PORT)}`;

const openInBrowser = (): void => {
  if (process.env["E2E_OPEN"] === "0") {
    return;
  }

  const opener =
    process.platform === "win32"
      ? { command: "cmd", args: ["/c", "start", "", url] }
      : { command: process.platform === "darwin" ? "open" : "xdg-open", args: [url] };

  spawn(opener.command, opener.args, { stdio: "ignore", detached: true }).unref();
};

// The port is the one thing that can be taken, and a watch run left over from
// last time is what usually takes it. An unhandled listen error prints a stack
// that says nothing about which window to close.
const watch = await startWatchServer(WATCH_PORT).catch((error: unknown) => {
  process.stdout.write(`\n  ${url} is taken: ${String(error)}\n`);
  process.stdout.write(`  an earlier watch run is probably still holding it\n\n`);
  process.exit(PORT_TAKEN);
});

openInBrowser();

process.stdout.write(`\n  watching: ${url}\n\n`);

const run = spawn(process.execPath, [VITEST, "run", "--config", CONFIG], {
  stdio: "inherit",
  env: { ...process.env, E2E_PACE_MS: PACE_MS, E2E_WATCH_PORT: String(WATCH_PORT) },
});

run.once("exit", () => {
  watch.finish();
  process.stdout.write(`\n  the chat stays readable — Ctrl+C here to let it go\n\n`);
});

// The open tab holds a keep-alive socket, and `close` waits for every connection
// to go idle — so without this, Ctrl+C hangs for as long as the browser is looking.
process.once("SIGINT", () => {
  watch.server.closeAllConnections();
  watch.server.close();
});
