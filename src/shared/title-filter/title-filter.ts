import type { RawJob } from "#shared/jobs/job-types.ts";


export interface TitleFilter {
  include: RegExp[];
  exclude: RegExp[];
}

// Pure: the filter arrives as an argument, so this never reaches for config.
export function passesTitleFilter(text: string, filter: TitleFilter): boolean {
  if (filter.exclude.some((pattern) => pattern.test(text))) {
    return false;
  }

  return filter.include.some((pattern) => pattern.test(text));
}

// Tags carry the stack far more reliably than the title alone, so match on both.
export function searchableText(job: RawJob): string {
  return `${job.title} ${(job.tags ?? []).join(" ")}`;
}
