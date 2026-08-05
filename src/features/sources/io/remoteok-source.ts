import { fetchJson } from "#shared/http/fetch-retry.ts";
import { toRemoteOkJobs } from "#sources/domain/remoteok-jobs.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const FEED_URL = "https://remoteok.com/api";

export async function collectRemoteOk(): Promise<RawJob[]> {
  return toRemoteOkJobs(await fetchJson(FEED_URL));
}
