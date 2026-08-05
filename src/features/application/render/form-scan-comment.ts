import { copy } from "#application/copy.en.ts";
import { FormScan } from "#application/domain/application-states.ts";
import type { FormAnswer } from "#application/domain/form-fields.ts";


export type FormScanOutcome =
  | { kind: typeof FormScan.NotScannable; url: string }
  | { kind: typeof FormScan.NoFields; formUrl: string }
  | { kind: typeof FormScan.Failed; formUrl: string; reason: string }
  | { kind: typeof FormScan.Answered; fieldCount: number; answers: FormAnswer[] };

export function formScanComment(outcome: FormScanOutcome): string {
  switch (outcome.kind) {
    case FormScan.NotScannable:
      return copy.formNotScannable(outcome.url);

    case FormScan.NoFields:
      return copy.formNoFields(outcome.formUrl);

    case FormScan.Failed:
      return copy.formScanFailed(outcome.reason, outcome.formUrl);

    case FormScan.Answered:
      return copy.formAnswersDrafted(outcome.fieldCount, outcome.answers.map(answerLine));
  }
}

const answerLine = (answer: FormAnswer): string =>
  copy.formAnswerLine(
    answer.label,
    answer.answer || copy.formAnswerBlank,
    answer.note ? copy.formAnswerNote(answer.note) : ""
  );
