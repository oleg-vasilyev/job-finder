import { config } from "#shared/config/config-instance.ts";
import { fetchLinkedInJob } from "#shared/linkedin/linkedin-job-fetch.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { passesTitleFilter } from "#shared/title-filter/title-filter.ts";
import { alertJobIds } from "#mail/domain/linkedin-alert.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";


const log = createLogger("mailmon");

const NOTHING = 0;

// From a LinkedIn alert digest, how many job links to ingest per run.
const ALERT_JOB_LIMIT = 12;

// Polite throttle between LinkedIn fetches (base delay + random jitter), so a
// digest of twelve postings does not read as a scraper.
const ALERT_THROTTLE_MIN_MS = 3000;
const ALERT_THROTTLE_JITTER_MS = 2000;

export async function ingestAlertJobs(alerts: MailItem[]): Promise<number> {
  let added = NOTHING;

  for (const jobId of alertJobIds(alerts).slice(NOTHING, ALERT_JOB_LIMIT)) {
    if (jobs.existsFromLinkedIn(jobId)) {
      continue;
    }

    if (await ingestOne(jobId)) {
      added++;
    }

    await sleep(ALERT_THROTTLE_MIN_MS + Math.random() * ALERT_THROTTLE_JITTER_MS);
  }

  if (added > NOTHING) {
    log.info(`+${added} jobs from linkedin alerts`);
  }

  return added;
}

// A posting that has come down, or a fetch that was refused, costs this one job
// and not the rest of the digest.
async function ingestOne(jobId: string): Promise<boolean> {
  try {
    const job = await fetchLinkedInJob(jobId);

    return Boolean(job && passesTitleFilter(job.title, config.titleFilter) && jobs.insert(job));
  } catch (e) {
    log.warn(`alert job ${jobId} fetch failed: ${(e as Error).message}`);

    return false;
  }
}
