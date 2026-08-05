import type { RawJob } from "#shared/jobs/job-types.ts";


export function fingerprint(job: RawJob): string {
  const normalise = (value: string): string => value.toLowerCase().replace(/\s+/g, " ").trim();
  const company = normalise(job.company) || new URL(job.url).hostname;

  return `${company}|${normalise(job.title)}`;
}
