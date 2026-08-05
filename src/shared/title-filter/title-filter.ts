import type { RawJob } from "#shared/jobs/job-types.ts";


export interface TitleFilter {
  include: RegExp[];
  exclude: RegExp[];
}

export function passesTitleFilter(text: string, filter: TitleFilter): boolean {
  if (filter.exclude.some((pattern) => pattern.test(text))) {
    return false;
  }

  return filter.include.some((pattern) => pattern.test(text));
}

export function searchableText(job: RawJob): string {
  return `${job.title} ${(job.tags ?? []).join(" ")}`;
}
