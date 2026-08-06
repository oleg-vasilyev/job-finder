import { JobSource } from "#shared/jobs/job-states.ts";
import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


interface RemoteOkJob {
  id?: string;
  position?: string;
  company?: string;
  location?: string;
  tags?: string[];
  url?: string;
  date?: string;
  description?: string;
  salary_min?: number;
  salary_max?: number;
}

const salaryOf = (job: RemoteOkJob): string =>
  job.salary_min && job.salary_max ? `$${job.salary_min}–$${job.salary_max}/year` : "";

export function toRemoteOkJobs(payload: unknown): RawJob[] {
  const listed: RemoteOkJob[] = Array.isArray(payload) ? (payload as RemoteOkJob[]) : [];

  return listed
    .filter((job) => Boolean(job.position) && Boolean(job.url))
    .map((job) => ({
      source: JobSource.RemoteOk,
      sourceId: job.id ? String(job.id) : undefined,
      title: String(job.position),
      company: job.company ?? "",
      location: job.location || "Remote",
      url: String(job.url),
      description: job.description ? collapseWhitespace(stripTags(job.description)) : undefined,
      salary: salaryOf(job),
      tags: job.tags,
      postedAt: job.date,
    }));
}
