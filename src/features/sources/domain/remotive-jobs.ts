import { JobSource } from "#shared/jobs/job-states.ts";
import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


interface RemotiveJob {
  id?: number | string;
  url?: string;
  title?: string;
  company_name?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
  publication_date?: string;
  tags?: string[];
}

const asJobs = (payload: unknown): RemotiveJob[] => {
  const listed = (payload as { jobs?: unknown })?.jobs;

  return Array.isArray(listed) ? (listed as RemotiveJob[]) : [];
};

export function toRemotiveJobs(payload: unknown): RawJob[] {
  return asJobs(payload)
    .filter((job) => Boolean(job.title) && Boolean(job.url))
    .map((job) => ({
      source: JobSource.Remotive,
      sourceId: job.id ? String(job.id) : undefined,
      title: String(job.title),
      company: String(job.company_name ?? ""),
      location: job.candidate_required_location || "Remote",
      url: String(job.url),
      description: job.description ? collapseWhitespace(stripTags(job.description)) : undefined,
      salary: job.salary || "",
      tags: job.tags,
      postedAt: job.publication_date,
    }));
}
