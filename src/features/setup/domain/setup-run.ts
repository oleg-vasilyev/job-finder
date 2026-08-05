import type { SetupStep, StepOutcome } from "#setup/domain/setup-step.ts";


const NOT_STOPPED = 0;

export interface StepReport {
  index: number;
  total: number;
  title: string;
  outcome: StepOutcome;
}

// Where the wizard got to. `stoppedAt` is the 1-based step that blocked, or
// zero when every step finished — which is what the exit code is read from.
export interface SetupRun {
  stoppedAt: number;
}

// Ordered, stop at the first blocker, report as it goes rather than at the end:
// the Trello step can take seconds, and a wizard that prints nothing until it
// is over looks hung.
export async function runSetup(
  steps: SetupStep[],
  report: (step: StepReport) => void
): Promise<SetupRun> {
  for (const [index, step] of steps.entries()) {
    const outcome = await step.run();
    report({ index: index + 1, total: steps.length, title: step.title, outcome });

    if (!outcome.done) {
      return { stoppedAt: index + 1 };
    }
  }

  return { stoppedAt: NOT_STOPPED };
}
