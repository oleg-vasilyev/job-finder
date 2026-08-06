import type { RawJob } from "#shared/jobs/job-types.ts";


const normalise = (value: string): string => value.toLowerCase().replace(/\s+/g, " ").trim();

const hostOrUrl = (url: string): string => {
  try {
    return new URL(url).hostname;
  } catch {
    return normalise(url);
  }
};

export function fingerprint(job: RawJob): string {
  const company = normalise(job.company) || hostOrUrl(job.url);

  return `${company}|${normalise(job.title)}`;
}
