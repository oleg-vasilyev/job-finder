import { asRecord, asWritten } from "#shared/parsing/parsed-values.ts";


export interface CardAttachment {
  id: string;
  name: string;
}

const listed = (answer: unknown): Record<string, unknown>[] =>
  (Array.isArray(answer) ? answer : []).map(asRecord);

export const idOf = (answer: unknown): string => asWritten(asRecord(answer)["id"]);

export const shortUrlOf = (answer: unknown): string => asWritten(asRecord(answer)["shortUrl"]);

export const cardIdsOf = (answer: unknown): string[] =>
  listed(answer)
    .map((card) => asWritten(card["id"]))
    .filter((id) => id !== "");

export const attachmentsOf = (answer: unknown): CardAttachment[] =>
  listed(answer).map((attachment) => ({
    id: asWritten(attachment["id"]),
    name: asWritten(attachment["name"]),
  }));
