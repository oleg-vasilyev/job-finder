import { setupSteps } from "./features/setup/steps.ts";
import { heading, say } from "./features/setup/ui.ts";


// Guided install. Every step is idempotent and reports what it found, so the
// wizard can be re-run as often as needed: it stops at the first step that
// needs something from you and picks up there next time.
if (!process.stdin.isTTY) {
  say("Setup asks questions, so it needs a real terminal window.");
  say("Open Command Prompt or PowerShell in the project folder and run: npm run setup");
  process.exit(1);
}

heading("Job Finder setup");

let stoppedAt = 0;

for (const [index, step] of setupSteps.entries()) {
  const position = `[${index + 1}/${setupSteps.length}]`;

  const outcome = await step.run();
  if (!outcome.done) {
    say(`${position} ${step.title}: ${outcome.detail}`);
    say();
    for (const line of outcome.todo ?? []) {
      say(`  → ${line}`);
    }

    stoppedAt = index + 1;
    break;
  }

  say(`${position} ${step.title}: ${outcome.detail}`);
}

say();

if (stoppedAt > 0) {
  say(`Stopped at step ${stoppedAt}. Do the above, then run \`npm run setup\` again.`);
  process.exit(1);
}

say("All set. Two commands from here:");
say("  npm start      — run the bot (approval buttons, /add, inbox watching)");
say("  npm run search — search for jobs once, right now");
