import { copy } from "#application/copy.en.ts";
import type { FormAnswer } from "#application/domain/form-fields.ts";


export type FormScanOutcome =
  | { kind: "not-scannable"; url: string }
  | { kind: "no-fields"; formUrl: string }
  | { kind: "failed"; formUrl: string; reason: string }
  | { kind: "answered"; fieldCount: number; answers: FormAnswer[] };

export function formScanComment(outcome: FormScanOutcome): string {
  switch (outcome.kind) {
    case "not-scannable":
      return copy.formNotScannable(outcome.url);

    case "no-fields":
      return copy.formNoFields(outcome.formUrl);

    case "failed":
      return copy.formScanFailed(outcome.reason, outcome.formUrl);

    case "answered":
      return copy.formAnswersDrafted(outcome.fieldCount, outcome.answers.map(answerLine));
  }
}

const answerLine = (answer: FormAnswer): string =>
  copy.formAnswerLine(
    answer.label,
    answer.answer || copy.formAnswerBlank,
    answer.note ? copy.formAnswerNote(answer.note) : ""
  );
