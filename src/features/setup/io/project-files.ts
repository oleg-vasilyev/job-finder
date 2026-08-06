import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { asRecord, asString } from "#shared/parsing/parsed-values.ts";
import { rootDir } from "#shared/config/env.ts";
import { Platform } from "#setup/domain/setup-states.ts";


const TEMPLATES: Array<{ from: string; to: string }> = [
  { from: ".env.example", to: ".env" },
  { from: "profile/profile.example.yaml", to: "profile/profile.yaml" },
  { from: "config/settings.example.yaml", to: "config/settings.yaml" },
];

export interface ProfileIdentity {
  name: string;
  email: string;
}

export function copyMissingTemplates(): string[] {
  const created: string[] = [];

  for (const { from, to } of TEMPLATES) {
    if (!existsSync(resolve(rootDir, to))) {
      copyFileSync(resolve(rootDir, from), resolve(rootDir, to));
      created.push(to);
    }
  }

  return created;
}

export function readProfileIdentity(): ProfileIdentity {
  const identity = asRecord(
    asRecord(parse(readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8")))["identity"]
  );

  return { name: asString(identity["name"], ""), email: asString(identity["email"], "") };
}

export function readChromePath(): string {
  const settings = asRecord(parse(readFileSync(resolve(rootDir, "config", "settings.yaml"), "utf8")));

  return asString(settings["chromePath"], "");
}

export function isClaudeInstalled(): boolean {
  const locate = process.platform === Platform.Windows ? "where" : "which";
  try {
    execFileSync(locate, ["claude"], { stdio: "ignore" });

    return true;
  } catch {
    return false;
  }
}

export async function countStoredJobs(): Promise<number> {
  const { jobs } = await import("#shared/repository/repository-instance.ts");

  return jobs.countAll();
}
