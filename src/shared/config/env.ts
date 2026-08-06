import { resolve } from "node:path";


export const rootDir = resolve(import.meta.dirname, "..", "..", "..");

export function requireEnv(env: Record<string, string>, key: string): string {
  const value = env[key];
  if (!value) {
    throw new Error(`.env is missing ${key}`);
  }

  return value;
}

export function loadEnv(
  source: Record<string, string | undefined> = process.env
): Record<string, string> {
  const isDefined = (entry: [string, string | undefined]): entry is [string, string] =>
    entry[1] !== undefined;

  return Object.fromEntries(Object.entries(source).filter(isDefined));
}

const relocation = loadEnv()["JOB_FINDER_HOME"];

export const homeDir = relocation ? resolve(rootDir, relocation) : rootDir;
