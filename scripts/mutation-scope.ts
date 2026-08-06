import { readFileSync } from "node:fs";


const CONFIG = "stryker.config.json";

const NEGATION = "!";

const SPECIAL = /[.+^${}()|[\]\\]/g;

const ANY_FOLDERS = "**/";

const ANY_NAME = /\*/g;

const patterns = (JSON.parse(readFileSync(CONFIG, "utf8")) as { mutate: string[] }).mutate;

const literally = (part: string): string => part.replace(SPECIAL, "\\$&").replace(ANY_NAME, "[^/]*");

const matcher = (glob: string): RegExp =>
  new RegExp(`^${glob.split(ANY_FOLDERS).map(literally).join("(?:.*/)?")}$`);

export const exclusions: readonly string[] = patterns.filter((glob) => glob.startsWith(NEGATION));

const excluded = exclusions.map((glob) => matcher(glob.slice(NEGATION.length)));

export const isMutable = (file: string): boolean =>
  !excluded.some((pattern) => pattern.test(file));
