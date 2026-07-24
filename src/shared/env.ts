import { readFileSync } from "node:fs";
import { resolve } from "node:path";


export const rootDir = resolve(import.meta.dirname, "..", "..");

export function loadEnv(): Record<string, string> {
  const raw = readFileSync(resolve(rootDir, ".env"), "utf8");
  return Object.fromEntries(
    raw
      .split(/\r?\n/)
      .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
  );
}
