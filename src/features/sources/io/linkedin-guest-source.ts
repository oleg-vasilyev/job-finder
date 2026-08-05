import { fetchText } from "#shared/http/fetch-retry.ts";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { extractCards } from "#sources/domain/linkedin-cards.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const log = createLogger("linkedin-guest");

const BASE = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";

// LinkedIn's guest endpoint returns 25 cards per page.
const RESULTS_PER_PAGE = 25;

// A short page means we've reached the end of a search — stop paging.
const MIN_PAGE_RESULTS = 10;

// Polite throttle between page fetches (base delay + random jitter).
const THROTTLE_MIN_MS = 4000;
const THROTTLE_JITTER_MS = 3000;

// Remote-only is a filter code on the guest endpoint, not a keyword.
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

      await new Promise((resolve) =>
        setTimeout(resolve, THROTTLE_MIN_MS + Math.random() * THROTTLE_JITTER_MS)
      );
    }
  }

  return jobs;
}
