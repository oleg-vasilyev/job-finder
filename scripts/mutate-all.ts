import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";


// `npx stryker run` over the whole tree does not finish: with perTest coverage
// and every file in scope, the initial run instruments some five thousand
// mutants against every test and times out having produced nothing. A slice at
// a time keeps the coverage map small, and the totals are what the single run
// would have reported. TECH-DEBT.md carries the entry.
const SLICES = [
  "src/features/sources",
  "src/features/ingest",
  "src/features/scoring",
  "src/features/application",
  "src/features/board",
  "src/features/digest",
  "src/features/mail",
  "src/features/bot",
  "src/features/setup",
  "src/shared",
  "src/run.ts",
  "src/setup.ts",
];

// telegram-listener.ts has no spec beside it, so Stryker refuses the slice with
// "No tests were executed" rather than scoring it zero. It is named here so the
// run reports it as unmeasured instead of quietly omitting it: a number that
// leaves something out without saying so is worse than a gap. What it holds is
// a `while (true)` around two scheduler calls, and a spec for that spends its
// effort on escaping the loop rather than on the five lines inside it.
const NO_SPEC_TO_RUN = ["src/telegram-listener.ts"];

// A --mutate flag replaces the whole array in stryker.config.json, negations
// included, so the excludes have to be repeated or the specs get mutated too.
const EXCLUDES = "!src/**/*.spec.ts,!src/**/*.stub.ts";

const REPORT = "reports/mutation/mutation.json";

const BREAK_THRESHOLD = 85;

const NOTHING = 0;

const PER_CENT = 100;

const FAILURE = 1;

interface Tally {
  killed: number;
  survived: number;
  noCoverage: number;
}

// The report is deleted first, so a slice that fails to run cannot be scored
// against the previous slice's numbers. That is not hypothetical: it turned a
// 90% tree into a reported 93% by counting shared/ four times.
const patternFor = (slice: string): string =>
  slice.endsWith(".ts") ? slice : `${slice}/**/*.ts`;

const runSlice = (slice: string): boolean => {
  rmSync(REPORT, { force: true });

  try {
    // shell: true because on Windows the executable is npx.cmd, which
    // execFileSync cannot resolve on its own.
    execFileSync("npx", ["stryker", "run", "--mutate", `${patternFor(slice)},${EXCLUDES}`], {
      stdio: "pipe",
      shell: true,
    });
  } catch {
    // A slice under the threshold exits non-zero; its report is still written,
    // and the totals below are what decides.
  }

  return existsSync(REPORT);
};

const tallyOfReport = (): Tally => {
  const report = JSON.parse(readFileSync(REPORT, "utf8")) as {
    files: Record<string, { mutants: Array<{ status: string }> }>;
  };
  const tally: Tally = { killed: 0, survived: 0, noCoverage: 0 };

  for (const file of Object.values(report.files)) {
    for (const mutant of file.mutants) {
      switch (mutant.status) {
        case "Killed":
        case "Timeout":
          tally.killed++;
          break;

        case "Survived":
          tally.survived++;
          break;

        case "NoCoverage":
          tally.noCoverage++;
          break;

        default:
          break;
      }
    }
  }

  return tally;
};

const scoreOf = (tally: Tally): number => {
  const total = tally.killed + tally.survived + tally.noCoverage;

  return total === NOTHING ? PER_CENT : (tally.killed / total) * PER_CENT;
};

const totals: Tally = { killed: 0, survived: 0, noCoverage: 0 };

for (const slice of SLICES) {
  if (!runSlice(slice)) {
    console.error(`  no report  ${slice} — the slice did not run, so nothing is counted for it`);
    process.exit(FAILURE);
  }

  const tally = tallyOfReport();

  totals.killed += tally.killed;
  totals.survived += tally.survived;
  totals.noCoverage += tally.noCoverage;

  const total = tally.killed + tally.survived + tally.noCoverage;
  console.log(`${scoreOf(tally).toFixed(2).padStart(7)}%  ${String(total).padStart(5)}  ${slice}`);
}

const score = scoreOf(totals);
const total = totals.killed + totals.survived + totals.noCoverage;

console.log(
  `\nwhole tree ${score.toFixed(2)}% — ${String(total)} mutants, ${String(totals.survived)} survived, ${String(totals.noCoverage)} never covered`
);
console.log(`not measured, no spec beside them: ${NO_SPEC_TO_RUN.join(", ")}`);

if (score < BREAK_THRESHOLD) {
  console.error(`under the ${String(BREAK_THRESHOLD)}% threshold`);
  process.exit(FAILURE);
}
