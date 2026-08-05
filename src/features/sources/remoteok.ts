import { fetchJson } from "#shared/http/fetch-retry.ts";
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

export async function collectRemoteOk(): Promise<RawJob[]> {
  const data = (await fetchJson("https://remoteok.com/api")) as RemoteOkJob[];
  const jobs: RawJob[] = [];
  for (const j of data) {
    if (!j.position || !j.url) {
      continue;
    }

    const salary =
      j.salary_min && j.salary_max ? `$${j.salary_min}–$${j.salary_max}/year` : "";
    jobs.push({
      source: "remoteok",
      sourceId: j.id ? String(j.id) : undefined,
      title: j.position,
      company: j.company ?? "",
      location: j.location || "Remote",
      url: j.url,
      description: j.description?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
      salary,
      tags: j.tags,
      postedAt: j.date,
    });
  }

  return jobs;
}
