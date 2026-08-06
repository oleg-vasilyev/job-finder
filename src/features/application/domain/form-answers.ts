import { asRecord, asText, asWritten } from "#shared/parsing/parsed-values.ts";
import type { FormAnswer } from "#application/domain/form-fields.ts";


export function toFormAnswers(reply: unknown): FormAnswer[] {
  if (!Array.isArray(reply)) {
    return [];
  }

  return reply.map(toFormAnswer).filter((answer) => answer.label.length > 0);
}

const toFormAnswer = (entry: unknown): FormAnswer => {
  const record = asRecord(entry);

  return {
    label: asWritten(record["label"]),
    answer: asWritten(record["answer"]),
    note: asText(record["note"]),
  };
};
