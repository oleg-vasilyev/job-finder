import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { rootDir } from "../../shared/env.ts";


const SETTINGS_PATH = resolve(rootDir, "config", "settings.yaml");

// Where Chrome installs itself on Windows, most likely first.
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

export function findChrome(): string | undefined {
  return windowsCandidates().find((candidate) => existsSync(candidate));
}

// settings.yaml is full of explanatory comments, so patch the one line instead
// of round-tripping the file through the YAML serialiser.
export function writeChromePath(chromePath: string): void {
  const text = readFileSync(SETTINGS_PATH, "utf8");
  const escaped = chromePath.replace(/\\/g, "\\\\");
  const patched = text.replace(/^chromePath:.*$/m, `chromePath: "${escaped}"`);

  writeFileSync(SETTINGS_PATH, patched, "utf8");
}
