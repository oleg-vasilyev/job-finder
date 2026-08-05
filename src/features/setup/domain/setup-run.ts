import type { SetupStep, StepOutcome } from "#setup/domain/setup-step.ts";


const NOT_STOPPED = 0;

export interface StepReport {
  index: number;
  total: number;
  title: string;
  outcome: StepOutcome;
}

export interface SetupRun {
  stoppedAt: number;
}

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
