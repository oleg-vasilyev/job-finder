import { fetchText } from "#shared/http/fetch-retry.ts";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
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

function extractCards(html: string): RawJob[] {
  const jobs: RawJob[] = [];
  const chunks = html.split(/<li[\s>]/).slice(1);
  for (const chunk of chunks) {
    const url = chunk.match(/class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/)?.[1];
    const title = chunk.match(/class="base-search-card__title[^"]*"[^>]*>\s*([\s\S]*?)\s*<\//)?.[1];
    const company =
      chunk.match(/class="base-search-card__subtitle[^"]*"[^>]*>\s*<a[^>]*>\s*([\s\S]*?)\s*<\//)?.[1] ??
      chunk.match(/class="base-search-card__subtitle[^"]*"[^>]*>\s*([\s\S]*?)\s*<\//)?.[1];
    const location = chunk.match(/class="job-search-card__location[^"]*"[^>]*>\s*([\s\S]*?)\s*<\//)?.[1];
    const postedAt = chunk.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    if (!url || !title) {
      continue;
    }

    jobs.push({
      source: "linkedin-guest",
      title: decode(title),
      company: decode(company ?? ""),
      location: decode(location ?? ""),
      url: url.split("?")[0] ?? url,
      postedAt,
    });
  }

  return jobs;
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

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
        params.set("f_WT", "2");
      }

      try {
        const html = await fetchText(`${BASE}?${params}`);
        const cards = extractCards(html);
        jobs.push(...cards);
        if (cards.length < MIN_PAGE_RESULTS) {
          break;
        }
      } catch (e) {
        log.warn(`"${search.keywords}" @ "${search.location}" p${page} failed: ${(e as Error).message}`);
        break;
      }

      await new Promise((r) => setTimeout(r, THROTTLE_MIN_MS + Math.random() * THROTTLE_JITTER_MS));
    }
  }

  return jobs;
}
