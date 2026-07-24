import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { rootDir } from "../../../shared/env.ts";
import type { Autostart } from "./types.ts";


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

  install() {
    execFileSync(
      "powershell",
      ["-ExecutionPolicy", "Bypass", "-File", resolve(rootDir, "scripts", "register-listener.ps1")],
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
