import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";
import { confirm, say } from "#setup/io/console.ts";
import type { Autostart } from "#setup/autostart/types.ts";


// The task name the PowerShell script registers; must match it exactly.
const TASK_NAME = "JobFinder Telegram Listener";

// The separate pipeline task older installs registered.
const LEGACY_TASK_NAME = "JobFinder Pipeline";

export const windowsAutostart: Autostart = {
  mechanism: "Windows Task Scheduler",

  isInstalled() {
    try {
      execFileSync("schtasks", ["/query", "/tn", TASK_NAME], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  },

  async install() {
    say();
    say("  By default the bot runs in a console window that shows what it's doing.");
    say("  Hidden instead, it runs in the background and writes to data\\bot.log.");
    const hidden = await confirm("  Hide the console window?");

    execFileSync(
      "powershell",
      [
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        resolve(rootDir, "scripts", "register-listener.ps1"),
        ...(hidden ? ["-Hidden"] : []),
      ],
      { stdio: "inherit" }
    );
  },

  removeLegacySearchTask() {
    try {
      execFileSync("schtasks", ["/query", "/tn", LEGACY_TASK_NAME], { stdio: "ignore" });
    } catch {
      return false;
    }

    execFileSync("schtasks", ["/delete", "/tn", LEGACY_TASK_NAME, "/f"], { stdio: "ignore" });
    return true;
  },
};
