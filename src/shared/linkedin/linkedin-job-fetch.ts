import { fetchText } from "#shared/http/fetch-retry.ts";
import { jobPageUrl, parseJobPage } from "#shared/linkedin/linkedin-job-page.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


export async function fetchLinkedInJob(jobId: string): Promise<RawJob | null> {
  return parseJobPage(await fetchText(jobPageUrl(jobId)), jobId);
}
