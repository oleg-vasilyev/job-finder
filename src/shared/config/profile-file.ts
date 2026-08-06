import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { homeDir } from "#shared/config/env.ts";


const PROFILE_PATH = resolve(homeDir, "profile", "profile.yaml");

export function requireProfileText(): string {
  return readFileSync(PROFILE_PATH, "utf8");
}

export function requireProfileData(): unknown {
  return parse(requireProfileText()) ?? {};
}

export function readProfileData(): unknown {
  if (!existsSync(PROFILE_PATH)) {
    return {};
  }

  return requireProfileData();
}
