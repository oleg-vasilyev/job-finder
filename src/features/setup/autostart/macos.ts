import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { copy } from "#setup/copy.en.ts";
import { say } from "#setup/io/console.ts";
import type { Autostart } from "#setup/autostart/types.ts";


const LABEL = "com.jobfinder.bot";
const AGENTS_DIR = resolve(homedir(), "Library", "LaunchAgents");
const PLIST_PATH = resolve(AGENTS_DIR, `${LABEL}.plist`);

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildPlist(): string {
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

function unloadAnyAgentAlreadyThere(): void {
  try {
    execFileSync("launchctl", ["bootout", `${serviceTarget()}/${LABEL}`], { stdio: "ignore" });
  } catch {
    return;
  }
}

export const macosAutostart: Autostart = {
  mechanism: copy.macosMechanism,

  isInstalled() {
    try {
      execFileSync("launchctl", ["print", `${serviceTarget()}/${LABEL}`], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  },

  async install() {
    mkdirSync(AGENTS_DIR, { recursive: true });
    mkdirSync(resolve(rootDir, "data"), { recursive: true });
    writeFileSync(PLIST_PATH, buildPlist(), "utf8");

    say(copy.macosWrotePlist(PLIST_PATH));

    unloadAnyAgentAlreadyThere();

    say(copy.macosBootstrap(serviceTarget(), PLIST_PATH));
    execFileSync("launchctl", ["bootstrap", serviceTarget(), PLIST_PATH], { stdio: "inherit" });

    say(copy.macosKickstart(`${serviceTarget()}/${LABEL}`));
    execFileSync("launchctl", ["kickstart", `${serviceTarget()}/${LABEL}`], { stdio: "inherit" });

    say(copy.macosLogs);
  },

  removeLegacySearchTask() {
    return false;
  },
};
