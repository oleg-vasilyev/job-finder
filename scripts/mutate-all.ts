import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { exclusions } from "#scripts/mutation-scope.ts";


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

const NO_SPEC_TO_RUN = ["src/telegram-listener.ts"];

const EXCLUDES = exclusions.join(",");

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

const patternFor = (slice: string): string =>
  slice.endsWith(".ts") ? slice : `${slice}/**/*.ts`;

const runSlice = (slice: string): boolean => {
  rmSync(REPORT, { force: true });

  spawnSync("npx", ["stryker", "run", "--mutate", `${patternFor(slice)},${EXCLUDES}`], {
    stdio: "pipe",
    shell: true,
  });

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
