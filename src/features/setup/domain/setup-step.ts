// A step either finishes or hands the user something to do and stops the wizard.
export interface StepOutcome {
  done: boolean;
  detail: string;
  todo?: string[];
}

export interface SetupStep {
  title: string;
  run(): Promise<StepOutcome>;
}

export function finished(detail: string): StepOutcome {
  return { done: true, detail };
}

export function blocked(detail: string, todo: string[]): StepOutcome {
  return { done: false, detail, todo };
}
