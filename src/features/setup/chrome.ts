import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";


const SETTINGS_PATH = resolve(rootDir, "config", "settings.yaml");

// Where Chrome installs itself, most likely location first.
function windowsCandidates(): string[] {
  const programFiles = process.env["ProgramFiles"] ?? "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
  const localAppData = process.env["LOCALAPPDATA"] ?? "";
  const suffix = "Google\\Chrome\\Application\\chrome.exe";

  return [
    resolve(programFiles, suffix),
    resolve(programFilesX86, suffix),
    ...(localAppData ? [resolve(localAppData, suffix)] : []),
  ];
}

function macosCandidates(): string[] {
  const app = "Google Chrome.app/Contents/MacOS/Google Chrome";

  return [
    resolve("/Applications", app),
    resolve(homedir(), "Applications", app),
    resolve("/Applications", "Chromium.app/Contents/MacOS/Chromium"),
  ];
}

function linuxCandidates(): string[] {
  return ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"];
}

const candidatesByPlatform: Record<string, () => string[]> = {
  win32: windowsCandidates,
  darwin: macosCandidates,
  linux: linuxCandidates,
};

export function findChrome(): string | undefined {
  const candidates = candidatesByPlatform[process.platform];

  return candidates?.().find((candidate) => existsSync(candidate));
}

// settings.yaml is full of explanatory comments, so patch the one line instead
// of round-tripping the file through the YAML serialiser.
export function writeChromePath(chromePath: string): void {
  const text = readFileSync(SETTINGS_PATH, "utf8");
  const escaped = chromePath.replace(/\\/g, "\\\\");
  const patched = text.replace(/^chromePath:.*$/m, `chromePath: "${escaped}"`);

  writeFileSync(SETTINGS_PATH, patched, "utf8");
}
