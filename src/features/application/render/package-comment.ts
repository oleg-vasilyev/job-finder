import { copy } from "#application/copy.en.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


export function packageComment(tailoring: Tailoring): string {
  return copy.packageComment(tailoring.cover_letter, answerLines(tailoring));
}

export function formAnswersFile(tailoring: Tailoring): string {
  return copy.formAnswersFile(
    Object.entries(tailoring.form_answers).map(([label, value]) =>
      copy.formAnswersFileEntry(label, value)
    )
  );
}

const answerLines = (tailoring: Tailoring): string[] =>
  Object.entries(tailoring.form_answers).map(([label, value]) =>
    copy.packageCommentAnswer(label, value)
  );
