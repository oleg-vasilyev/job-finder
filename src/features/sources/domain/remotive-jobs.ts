import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


// Remotive answers with { jobs: [...] }. The payload arrives as `unknown`
// because it comes off the network: a board that changes its shape must yield
// no jobs, not a crash in the middle of a pass.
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
  return asJobs(payload).map((job) => ({
    source: "remotive",
    sourceId: String(job.id),
    title: String(job.title ?? ""),
    company: String(job.company_name ?? ""),
    location: job.candidate_required_location || "Remote",
    url: String(job.url ?? ""),
    description: job.description ? collapseWhitespace(stripTags(job.description)) : undefined,
    salary: job.salary || "",
    tags: job.tags,
    postedAt: job.publication_date,
  }));
}
