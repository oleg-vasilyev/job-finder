import { copy } from "#setup/copy.en.ts";
import { runSetup } from "#setup/domain/setup-run.ts";
import { say, sayAll } from "#setup/io/console.ts";
import { closingLines, headingLines, stepLines } from "#setup/render/setup-report.ts";
import { setupSteps } from "#setup/steps.ts";


const EXIT_UNFINISHED = 1;

const STOPPED_AT_NOTHING = 0;


if (!process.stdin.isTTY) {
  sayAll(copy.needsTerminal);
  process.exit(EXIT_UNFINISHED);
}

sayAll(headingLines(copy.title));

const { stoppedAt } = await runSetup(setupSteps, (report) => {
  sayAll(stepLines(report));
});

say();
sayAll(closingLines(stoppedAt));

if (stoppedAt > STOPPED_AT_NOTHING) {
  process.exit(EXIT_UNFINISHED);
}
