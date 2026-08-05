import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { deriveConfig } from "#shared/config/derive-config.ts";
import { rootDir } from "#shared/config/env.ts";
import { readProfileData } from "#shared/config/profile-file.ts";


const SETTINGS_PATH = resolve(rootDir, "config", "settings.yaml");

function readSettings(): unknown {
  if (!existsSync(SETTINGS_PATH)) {
    return {};
  }

  return parse(readFileSync(SETTINGS_PATH, "utf8")) ?? {};
}

export const config = deriveConfig(readSettings(), readProfileData());
