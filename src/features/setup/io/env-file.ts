import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { rootDir } from "#shared/config/env.ts";


const ENV_PATH = resolve(rootDir, ".env");

const NOT_FOUND = -1;

const QUOTED = /^(?<quote>["'])(?<value>.*)\k<quote>$/s;

const unquoted = (value: string): string => QUOTED.exec(value)?.groups?.["value"] ?? value;

export function readEnvValues(): Record<string, string> {
  if (!existsSync(ENV_PATH)) {
    return {};
  }

  return Object.fromEntries(
    readFileSync(ENV_PATH, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
      .map((line) => [
        line.slice(0, line.indexOf("=")).trim(),
        unquoted(line.slice(line.indexOf("=") + 1).trim()),
      ])
  );
}

export function writeEnvValues(updates: Record<string, string>): void {
  const lines = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, "utf8").split(/\r?\n/) : [];

  for (const [key, value] of Object.entries(updates)) {
    const index = lines.findIndex((line) => line.trimStart().startsWith(`${key}=`));
    if (index === NOT_FOUND) {
      lines.push(`${key}=${value}`);
      continue;
    }

    lines[index] = `${key}=${value}`;
  }

  writeFileSync(ENV_PATH, lines.join("\n"), "utf8");
}
