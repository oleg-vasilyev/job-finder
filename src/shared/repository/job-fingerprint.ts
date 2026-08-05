import type { RawJob } from "#shared/jobs/job-types.ts";


// The dedup key: two postings are the same job when company and title match,
// whitespace and case ignored. Sources disagree about capitalisation and pad
// titles with spaces, so comparing them raw would store the same job four
// times. A posting with no company falls back to its host, which is the only
// other thing that identifies the employer.
export function fingerprint(job: RawJob): string {
  const normalise = (value: string): string => value.toLowerCase().replace(/\s+/g, " ").trim();
  const company = normalise(job.company) || new URL(job.url).hostname;

  return `${company}|${normalise(job.title)}`;
}
