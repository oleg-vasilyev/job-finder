import { resolve } from "node:path";


export const rootDir = resolve(import.meta.dirname, "..", "..", "..");

// Read a value that the app cannot run without. Fails loudly at startup
// instead of silently passing `undefined` to an external API.
export function requireEnv(env: Record<string, string>, key: string): string {
  const value = env[key];
  if (!value) {
    throw new Error(`.env is missing ${key}`);
  }

  return value;
}

// Node loads the file, we do not parse it: the entry points pass --env-file, so
// this is a copy of process.env and nothing else. The hand-rolled reader that
// used to live here read .env directly, which let a run see values the command
// that started it never asked for.
//
// The source is an argument because process.env never holds an undefined value,
// and dropping those is the only branch this function has.
export function loadEnv(
  source: Record<string, string | undefined> = process.env
): Record<string, string> {
  const isDefined = (entry: [string, string | undefined]): entry is [string, string] =>
    entry[1] !== undefined;

  return Object.fromEntries(Object.entries(source).filter(isDefined));
}
