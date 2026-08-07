import { fetchText } from "#shared/http/fetch-retry.ts";
import { jobBoardRoots } from "#shared/http/job-board-roots.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { extractCards } from "#sources/domain/linkedin-cards.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const log = createLogger("linkedin-guest");

const BASE = `${jobBoardRoots.linkedin}/jobs-guest/jobs/api/seeMoreJobPostings/search`;

const RESULTS_PER_PAGE = 25;

const MIN_PAGE_RESULTS = 10;

const THROTTLE_MIN_MS = 4000;
const THROTTLE_JITTER_MS = 3000;

const REMOTE_FILTER = "2";

export async function collectLinkedInGuest(): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (const search of config.linkedinGuest.searches) {
    for (let page = 0; page < config.linkedinGuest.pagesPerSearch; page++) {
      const params = new URLSearchParams({
        keywords: search.keywords,
        location: search.location,
        start: String(page * RESULTS_PER_PAGE),
      });
      if (search.remoteOnly) {
        params.set("f_WT", REMOTE_FILTER);
      }

      try {
        const cards = extractCards(await fetchText(`${BASE}?${String(params)}`));
        jobs.push(...cards);
        if (cards.length < MIN_PAGE_RESULTS) {
          break;
        }
      } catch (e) {
        log.warn(
          `"${search.keywords}" @ "${search.location}" p${String(page)} failed: ${(e as Error).message}`
        );
        break;
      }

      await sleep(THROTTLE_MIN_MS + Math.random() * THROTTLE_JITTER_MS);
    }
  }

  return jobs;
}
