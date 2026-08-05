import { macosAutostart } from "#setup/autostart/macos.ts";
import { windowsAutostart } from "#setup/autostart/windows.ts";
import type { Autostart } from "#setup/autostart/types.ts";


// Linux would need a third implementation (a systemd user unit); until someone
// writes it, the bot there is started by hand with `npm start`.
const unsupportedAutostart: Autostart = {
  mechanism: `no autostart for ${process.platform}`,

  isInstalled() {
    return false;
  },

  async install() {
    throw new Error(`autostart is not implemented for ${process.platform}`);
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
