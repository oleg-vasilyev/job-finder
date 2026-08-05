import { fetchJson } from "#shared/http/fetch-retry.ts";
import { config } from "#shared/config/config-instance.ts";
import { toRemotiveJobs } from "#sources/domain/remotive-jobs.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const RESULTS_PER_SEARCH = 100;

const searchUrl = (search: string): string =>
  `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(search)}&limit=${String(RESULTS_PER_SEARCH)}`;

export async function collectRemotive(): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (const search of config.remotive.searches) {
    jobs.push(...toRemotiveJobs(await fetchJson(searchUrl(search))));
  }

  return jobs;
}
