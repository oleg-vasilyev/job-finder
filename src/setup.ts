import { copy } from "#setup/copy.en.ts";
import { runSetup } from "#setup/domain/setup-run.ts";
import { say, sayAll } from "#setup/io/console.ts";
import { closingLines, headingLines, stepLines } from "#setup/render/setup-report.ts";
import { setupSteps } from "#setup/steps.ts";


// Exit code the shell reads as "the wizard did not finish".
const UNFINISHED = 1;

const NOT_STOPPED = 0;

// Guided install. Every step is idempotent and reports what it found, so the
// wizard can be re-run as often as needed: it stops at the first step that
// needs something from you and picks up there next time.
if (!process.stdin.isTTY) {
  sayAll(copy.needsTerminal);
  process.exit(UNFINISHED);
}

sayAll(headingLines(copy.title));

const { stoppedAt } = await runSetup(setupSteps, (report) => {
  sayAll(stepLines(report));
});

say();
sayAll(closingLines(stoppedAt));

if (stoppedAt > NOT_STOPPED) {
  process.exit(UNFINISHED);
}
