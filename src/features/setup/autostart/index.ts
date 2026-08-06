import { copy } from "#setup/copy.en.ts";
import { macosAutostart } from "#setup/autostart/macos.ts";
import { windowsAutostart } from "#setup/autostart/windows.ts";
import type { Autostart } from "#setup/autostart/types.ts";


const unsupportedAutostart: Autostart = {
  mechanism: copy.noMechanism(process.platform),

  isInstalled() {
    return false;
  },

  async install() {
    throw new Error(copy.autostartNotImplemented(process.platform));
  },

  removeLegacySearchTask() {
    return false;
  },
};

const byPlatform: Record<string, Autostart> = {
  win32: windowsAutostart,
  darwin: macosAutostart,
};

export const autostart: Autostart = byPlatform[process.platform] ?? unsupportedAutostart;

export const autostartSupported = process.platform in byPlatform;
