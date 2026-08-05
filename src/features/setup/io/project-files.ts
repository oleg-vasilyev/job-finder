import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { rootDir } from "#shared/config/env.ts";


// The files a user fills in. Copied from their examples on the first run and
// never overwritten afterwards — the wizard is re-run often.
const TEMPLATES: Array<{ from: string; to: string }> = [
  { from: ".env.example", to: ".env" },
  { from: "profile/profile.example.yaml", to: "profile/profile.yaml" },
  { from: "config/settings.example.yaml", to: "config/settings.yaml" },
];

export interface ProfileIdentity {
  name: string;
  email: string;
}

// Returns what it created, which is nothing on every run but the first.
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
  const profile = parse(readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8")) as {
    identity?: { name?: string; email?: string };
  };

  return { name: profile.identity?.name ?? "", email: profile.identity?.email ?? "" };
}

export function readChromePath(): string {
  const settings = parse(readFileSync(resolve(rootDir, "config", "settings.yaml"), "utf8")) as {
    chromePath?: string;
  };

  return settings.chromePath ?? "";
}

// Scoring and writing go through the Claude CLI. An API key is not a
// substitute yet — nothing in the code reads ANTHROPIC_API_KEY.
export function isClaudeInstalled(): boolean {
  const locate = process.platform === "win32" ? "where" : "which";
  try {
    execFileSync(locate, ["claude"], { stdio: "ignore" });

    return true;
  } catch {
    return false;
  }
}

// Imported late, not at the top: creating the connection also creates the
// schema, and it needs the config files the earlier steps just wrote.
export async function countStoredJobs(): Promise<number> {
  const { db } = await import("#shared/repository/connection.ts");
  const row = db.prepare("SELECT COUNT(*) AS count FROM jobs").get() as { count: number };

  return row.count;
}
