import { copy } from "#setup/copy.en.ts";
import type { StepReport } from "#setup/domain/setup-run.ts";


// What one finished step prints: its place in the run, its title, and what it
// found. A blocked step adds the list of things to do about it.
export function stepLines(report: StepReport): string[] {
  const position = copy.position(String(report.index), String(report.total));
  const line = copy.stepLine(position, report.title, report.outcome.detail);
  if (report.outcome.done) {
    return [line];
  }

  return [line, "", ...(report.outcome.todo ?? []).map((todo) => copy.todoLine(todo))];
}

export function closingLines(stoppedAt: number): string[] {
  return stoppedAt > 0 ? [copy.stoppedAt(String(stoppedAt))] : [...copy.allSet];
}

export function headingLines(text: string): string[] {
  return ["", text, copy.headingRule.repeat(text.length)];
}
