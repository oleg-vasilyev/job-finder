import { fetchJson } from "#shared/http/fetch-retry.ts";
import { jobBoardRoots } from "#shared/http/job-board-roots.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { toAshbyJobs, toGreenhouseJobs, toLeverJobs } from "#sources/domain/ats-jobs.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const log = createLogger("ats");

const BOARD_THROTTLE_MS = 500;

const ERROR_TRUNC = 120;

interface Board {
  kind: string;
  slugs: string[];
  fetch(slug: string): Promise<RawJob[]>;
}

const boards = (): Board[] => [
  {
    kind: "greenhouse",
    slugs: config.atsWatchlist.greenhouse,
    fetch: async (slug) =>
      toGreenhouseJobs(
        await fetchJson(`${jobBoardRoots.greenhouse}/${slug}/jobs?content=true`),
        slug
      ),
  },
  {
    kind: "lever",
    slugs: config.atsWatchlist.lever,
    fetch: async (slug) =>
      toLeverJobs(await fetchJson(`${jobBoardRoots.lever}/${slug}?mode=json`), slug),
  },
  {
    kind: "ashby",
    slugs: config.atsWatchlist.ashby,
    fetch: async (slug) =>
      toAshbyJobs(
        await fetchJson(`${jobBoardRoots.ashby}/${slug}`),
        slug
      ),
  },
];

export async function collectAts(): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (const board of boards()) {
    for (const slug of board.slugs) {
      try {
        jobs.push(...(await board.fetch(slug)));
      } catch (e) {
        log.warn(`${board.kind}:${slug} failed: ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
      }

      await sleep(BOARD_THROTTLE_MS);
    }
  }

  return jobs;
}
