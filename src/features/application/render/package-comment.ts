import { copy } from "#application/copy.en.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


// The card comment carries the letter and the answers so the whole package can
// be read on the phone, without opening the folder on this machine.
export function packageComment(tailoring: Tailoring): string {
  return copy.packageComment(tailoring.cover_letter, answerLines(tailoring));
}

// The same answers as a file in the package folder, for filling the form at a
// desk with the folder open.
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
