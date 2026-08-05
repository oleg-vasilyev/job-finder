import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";


const BASELINE = process.env.MUTATE_AGAINST ?? "origin/main";

const NOTHING = 0;

const MUTABLE = /^src\/.*\.ts$/;

// Basenames, not paths: a rule tied to a folder stops matching the moment the
// file moves, and says nothing when it does. Unique basenames are a project
// rule, so a basename pattern cannot catch a second file by accident.
// connection.ts and schema.ts are excluded because they can only be exercised
// against a real SQLite, which is what the integration spec is for.
const NOT_MUTABLE =
  /\.(spec|stub)\.ts$|(connection|schema|repository-instance|repository-contract)\.ts$/;

const gitLines = (...args: readonly string[]): readonly string[] =>
  execFileSync("git", args, { encoding: "utf8" })
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > NOTHING);

const changedFiles = (): readonly string[] => [
  ...gitLines("diff", "--name-only", BASELINE),
  ...gitLines("ls-files", "--others", "--exclude-standard"),
];

const mutableChanges = (): readonly string[] => [
  ...new Set(changedFiles().filter((file) => MUTABLE.test(file) && !NOT_MUTABLE.test(file))),
];

// Mutate only what a spec sits beside. A file with no spec scores zero and
// teaches nothing the coverage report has not already said, and while the tree
// is being specced feature by feature it would drown the phases that do have
// specs in the ones that do not — a phase that only moved a file would fail a
// gate about code it never touched. Once every file has its spec this filter
// stops removing anything, and the gate is FoolProof's again.
const hasSpec = (file: string): boolean =>
  [".spec.ts", ".integration.spec.ts"].some((suffix) =>
    existsSync(file.replace(/\.ts$/, suffix))
  );

const run = (): number => {
  const changed = mutableChanges();
  const files = changed.filter(hasSpec);
  const unspecced = changed.length - files.length;

  if (unspecced > NOTHING) {
    console.log(`skipping ${String(unspecced)} changed file(s) with no spec beside them`);
  }

  if (files.length === NOTHING) {
    console.log(`no specced source changed against ${BASELINE} — nothing to mutate`);

    return NOTHING;
  }

  console.log(`mutating ${String(files.length)} changed file(s):`);
  for (const file of files) {
    console.log(`  ${file}`);
  }

  const stryker = spawnSync("npx", ["stryker", "run", "--mutate", files.join(",")], {
    stdio: "inherit",
    shell: true,
  });

  return stryker.status ?? NOTHING;
};

process.exit(run());
