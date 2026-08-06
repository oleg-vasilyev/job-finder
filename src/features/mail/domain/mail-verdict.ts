import { asRecord, asText } from "#shared/parsing/parsed-values.ts";
import { MailCategory } from "#mail/domain/mail-states.ts";


export interface MailVerdict {
  index: number;
  category: MailCategory;
  company?: string;
  matched_job_id?: number | null;
  gist?: string;
}

export interface WhatWasAsked {
  mails: number;
  offered: ReadonlySet<number>;
}

const CATEGORIES = new Set<string>(Object.values(MailCategory));

const asIndex = (value: unknown, mails: number): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < mails
    ? value
    : undefined;

const asCategory = (value: unknown): MailCategory =>
  typeof value === "string" && CATEGORIES.has(value)
    ? (value as MailCategory)
    : MailCategory.Other;

const asOfferedJobId = (value: unknown, offered: ReadonlySet<number>): number | undefined =>
  typeof value === "number" && offered.has(value) ? value : undefined;

export function toMailVerdicts(reply: unknown, asked: WhatWasAsked): MailVerdict[] {
  if (!Array.isArray(reply)) {
    return [];
  }

  const verdicts: MailVerdict[] = [];
  for (const entry of reply) {
    const record = asRecord(entry);
    const index = asIndex(record["index"], asked.mails);
    if (index === undefined) {
      continue;
    }

    verdicts.push({
      index,
      category: asCategory(record["category"]),
      company: asText(record["company"]),
      matched_job_id: asOfferedJobId(record["matched_job_id"], asked.offered),
      gist: asText(record["gist"]),
    });
  }

  return verdicts;
}
