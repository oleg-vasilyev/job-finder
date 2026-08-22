import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// The installation the scenarios run against: its own settings, its own profile,
// its own database and its own `out/`. `JOB_FINDER_HOME` points the bot at it, so
// nothing a scenario writes lands in the checkout and nothing the developer has
// configured for themselves can change what a scenario sees.
//
// That last half is the point. Before this folder existed the bot under test read
// the real `config/settings.yaml` and `profile/profile.yaml` — so the score
// thresholds, the search keywords and the CV facts of whoever ran the gate were
// quietly part of every assertion.
//
// The profile is deliberately not the shipped example. A scenario that finds
// "Nova" in a cover letter has proof the bot read *this* file.

const projectRoot = resolve(import.meta.dirname, "..");

const SHIMS_DIR = resolve(import.meta.dirname, "shims");

const EXECUTABLE = 0o755;

const ON_WINDOWS = process.platform === "win32";

const SHIMS = ["claude", "chrome"];

const launcherFor = (name: string): string =>
  ON_WINDOWS
    ? `@echo off\r\nnode "%~dp0fake-${name}.mjs" %*\r\n`
    : `#!/bin/sh\nexec node "$(dirname "$0")/fake-${name}.mjs" "$@"\n`;

const launcherName = (name: string): string => (ON_WINDOWS ? `${name}.cmd` : name);

const PROFILE = `identity:
  name: Jane Nova
  location: Berlin, Germany
  address: Novastrasse 4, Berlin
  phone: "+49 000 0000000"
  email: jane.nova@example.com
  linkedin: https://linkedin.com/in/jane-nova
  languages:
    - lang: English
      level: C2

targets:
  roles_primary:
    - Senior Frontend Engineer
  roles_secondary: []
  primary_stack: [React, TypeScript]
  off_stack: [Angular]
  work_modes: [remote, hybrid-berlin]
  home_country: Germany
  reachable: [remote-anywhere, EU]
  apply_languages: [en]
  hard_exclusions: []

compensation:
  floor_gross_annual_usd: 80000
  target_gross_annual_usd: 95000

positioning:
  ic: >-
    Frontend engineer with ten years building production web apps in React and
    TypeScript.

experience:
  - company: Nova Systems
    period: 2020 - present
    roles:
      - title: Senior Frontend Engineer
        period: 2020 - present
        facts:
          - Rebuilt the checkout as a component library used by three teams.
        stack: [React, TypeScript]

skills:
  core: [React, TypeScript]
  testing: [Vitest, Playwright]

education:
  - BSc Computer Science - Nova University, 2011-2015

form_defaults:
  notice_period: "1 month"
  salary_expectation: "EUR 95,000 gross, negotiable"
  work_authorization: "EU citizen; no sponsorship required"

scoring_hints:
  bonus:
    - office in Berlin
  dealbreakers:
    - Angular required as the main stack
`;

const settingsFor = (chromePath: string): string => `llm:
  scoringModel: haiku
  packageModel: haiku

thresholds:
  prepare: 75
  review: 60

# Pinned to the pace the scenarios were written against, so that retuning the
# shipped defaults for a dry market cannot quietly change what a scenario waits
# for. Only the first check of each kind ever falls inside a scenario's lifetime.
schedule:
  boardMinutes: 1
  mailMinutes: 20
  pipelineHours: 2

sources:
  linkedin:
    pagesPerSearch: 1
  atsWatchlist:
    greenhouse: [acme-labs]
    lever: []
    ashby: []

chromePath: ${JSON.stringify(chromePath)}
`;

export interface ScratchHome {
  readonly relative: string;
  readonly path: string;
  readonly binDir: string;
  readonly databasePath: string;
  forgetLastScenario(): void;
  claudePrompts(): readonly string[];
  chromeRenders(): readonly string[];
  packageFolders(): readonly string[];
  packagedFile(name: string): string;
  packagedBytes(name: string): number;
  packagedFiles(): readonly string[];
}

// Everything a scenario leaves behind, and therefore everything the next one has
// to be given back empty. The database is not here: its rows are wiped by
// `emptyTables`, because the schema has to survive.
const LEFTOVERS = ["out", "claude-calls.jsonl", "chrome-calls.jsonl", "claude-refused.txt"];

export const DATABASE_IN_HOME = "data/jobs.db";

const PACKAGES = "out/packages";

const linesOf = (file: string): readonly string[] =>
  existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => line.trim() !== "")
    : [];

const foldersIn = (folder: string): readonly string[] =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];

export const buildScratchHome = (relative: string): ScratchHome => {
  const path = resolve(projectRoot, relative);

  rmSync(path, { recursive: true, force: true });

  const binDir = resolve(path, "bin");
  for (const folder of ["config", "profile", "data", "bin"]) {
    mkdirSync(resolve(path, folder), { recursive: true });
  }

  for (const shim of SHIMS) {
    copyFileSync(resolve(SHIMS_DIR, `fake-${shim}.mjs`), resolve(binDir, `fake-${shim}.mjs`));

    const launcher = resolve(binDir, launcherName(shim));
    writeFileSync(launcher, launcherFor(shim), "utf8");
    if (!ON_WINDOWS) {
      chmodSync(launcher, EXECUTABLE);
    }
  }

  writeFileSync(resolve(path, "profile", "profile.yaml"), PROFILE, "utf8");
  writeFileSync(
    resolve(path, "config", "settings.yaml"),
    settingsFor(resolve(binDir, launcherName("chrome"))),
    "utf8"
  );

  const onlyPackage = (): string => {
    const folders = foldersIn(resolve(path, PACKAGES));
    const folder = folders[0];

    if (folder === undefined) {
      throw new Error(`no package folder under ${PACKAGES} — the bot built none`);
    }

    return resolve(path, PACKAGES, folder);
  };

  return {
    relative,
    path,
    binDir,
    databasePath: resolve(path, DATABASE_IN_HOME),

    forgetLastScenario: () => {
      for (const leftover of LEFTOVERS) {
        rmSync(resolve(path, leftover), { recursive: true, force: true });
      }
    },

    claudePrompts: () =>
      linesOf(resolve(path, "claude-calls.jsonl")).map(
        (line) => String((JSON.parse(line) as { prompt: unknown }).prompt)
      ),

    chromeRenders: () =>
      linesOf(resolve(path, "chrome-calls.jsonl")).map(
        (line) => String((JSON.parse(line) as { pageUrl: unknown }).pageUrl)
      ),

    packageFolders: () => foldersIn(resolve(path, PACKAGES)),

    packagedFiles: () => readdirSync(onlyPackage()).sort(),

    packagedFile: (name) => readFileSync(resolve(onlyPackage(), name), "utf8"),

    packagedBytes: (name) => readFileSync(resolve(onlyPackage(), name)).length,
  };
};
