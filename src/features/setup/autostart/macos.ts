import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { say } from "#setup/io/console.ts";
import type { Autostart } from "#setup/autostart/types.ts";


const LABEL = "com.jobfinder.bot";
const AGENTS_DIR = resolve(homedir(), "Library", "LaunchAgents");
const PLIST_PATH = resolve(AGENTS_DIR, `${LABEL}.plist`);

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// launchd starts jobs with a bare PATH (/usr/bin:/bin:/usr/sbin:/sbin), which
// would not find the `claude` CLI installed by npm or Homebrew. Freeze the PATH
// of the terminal running setup into the agent so the bot sees the same tools.
function buildPlist(): string {
  // --env-file is not optional: the app reads its secrets from process.env and
  // no longer parses .env itself, so a bare `node telegram-listener.ts` would
  // start a bot with no token. launchd runs from WorkingDirectory, so the
  // relative path resolves.
  const entries: Array<[string, string]> = [
    ["node", process.execPath],
    ["envFile", "--env-file=.env"],
    ["script", resolve(rootDir, "src", "telegram-listener.ts")],
    ["cwd", rootDir],
    ["log", resolve(rootDir, "data", "bot.log")],
    ["errorLog", resolve(rootDir, "data", "bot.error.log")],
    ["path", process.env["PATH"] ?? ""],
  ];
  const value = Object.fromEntries(entries.map(([key, raw]) => [key, escapeXml(raw)]));

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${value["node"]}</string>
    <string>${value["envFile"]}</string>
    <string>${value["script"]}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${value["cwd"]}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${value["path"]}</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${value["log"]}</string>
  <key>StandardErrorPath</key>
  <string>${value["errorLog"]}</string>
</dict>
</plist>
`;
}

function serviceTarget(): string {
  return `gui/${process.getuid?.() ?? 0}`;
}

export const macosAutostart: Autostart = {
  mechanism: "launchd",

  isInstalled() {
    try {
      execFileSync("launchctl", ["print", `${serviceTarget()}/${LABEL}`], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  },

  // Every command is printed before it runs: this path cannot be tested on the
  // machine the project is developed on, so the user has to be able to see what
  // happened and finish by hand if launchctl refuses.
  // launchd agents have no window to hide: the bot always runs in the
  // background, with its output in data/bot.log.
  async install() {
    mkdirSync(AGENTS_DIR, { recursive: true });
    mkdirSync(resolve(rootDir, "data"), { recursive: true });
    writeFileSync(PLIST_PATH, buildPlist(), "utf8");

    say(`  wrote ${PLIST_PATH}`);

    // An older copy of the agent has to be unloaded first; it is absent on a
    // first install, and launchctl treats that as an error, so ignore it.
    try {
      execFileSync("launchctl", ["bootout", `${serviceTarget()}/${LABEL}`], { stdio: "ignore" });
    } catch {
      // nothing loaded yet
    }

    say(`  launchctl bootstrap ${serviceTarget()} ${PLIST_PATH}`);
    execFileSync("launchctl", ["bootstrap", serviceTarget(), PLIST_PATH], { stdio: "inherit" });

    say(`  launchctl kickstart ${serviceTarget()}/${LABEL}`);
    execFileSync("launchctl", ["kickstart", `${serviceTarget()}/${LABEL}`], { stdio: "inherit" });

    say("  logs: data/bot.log and data/bot.error.log");
  },

  // macOS support arrived after the bot took over scheduling, so there has
  // never been a separate search agent to clean up here.
  removeLegacySearchTask() {
    return false;
  },
};
