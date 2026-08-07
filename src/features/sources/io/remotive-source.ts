import { fetchJson } from "#shared/http/fetch-retry.ts";
import { jobBoardRoots } from "#shared/http/job-board-roots.ts";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { toRemotiveJobs } from "#sources/domain/remotive-jobs.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const log = createLogger("remotive");

const RESULTS_PER_SEARCH = 100;

const ERROR_TRUNC = 120;

const searchUrl = (search: string): string =>
  `${jobBoardRoots.remotive}/remote-jobs?search=${encodeURIComponent(search)}&limit=${String(RESULTS_PER_SEARCH)}`;

export async function collectRemotive(): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (const search of config.remotive.searches) {
    try {
      jobs.push(...toRemotiveJobs(await fetchJson(searchUrl(search))));
    } catch (e) {
      log.warn(`remotive "${search}" failed: ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
    }
  }

  return jobs;
}
