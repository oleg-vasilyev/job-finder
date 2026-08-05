import { fetchJson } from "#shared/http/fetch-retry.ts";
import { config } from "#shared/config/config-instance.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  candidate_required_location: string;
  salary: string;
  description: string;
  publication_date: string;
  tags: string[];
}

export async function collectRemotive(): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (const search of config.remotive.searches) {
    const data = (await fetchJson(
      `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(search)}&limit=100`
    )) as { jobs: RemotiveJob[] };
    for (const j of data.jobs ?? []) {
      jobs.push({
        source: "remotive",
        sourceId: String(j.id),
        title: j.title,
        company: j.company_name,
        location: j.candidate_required_location || "Remote",
        url: j.url,
        description: j.description?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
        salary: j.salary || "",
        tags: j.tags,
        postedAt: j.publication_date,
      });
    }
  }
  return jobs;
}
