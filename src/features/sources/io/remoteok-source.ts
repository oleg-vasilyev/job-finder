import { fetchJson } from "#shared/http/fetch-retry.ts";
import { jobBoardRoots } from "#shared/http/job-board-roots.ts";
import { toRemoteOkJobs } from "#sources/domain/remoteok-jobs.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


export async function collectRemoteOk(): Promise<RawJob[]> {
  return toRemoteOkJobs(await fetchJson(jobBoardRoots.remoteok));
}
