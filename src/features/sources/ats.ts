import { fetchJson } from "#shared/http/fetch-retry.ts";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const log = createLogger("ats");

// Cap a stored description so a single posting can't bloat the DB.
const DESCRIPTION_CHARS = 8000;

// Pause between board fetches to stay polite to each ATS API.
const BOARD_THROTTLE_MS = 500;

// How much of an error message to keep in the log line.
const ERROR_TRUNC = 120;

const strip = (html: string) =>
  html
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function greenhouse(slug: string): Promise<RawJob[]> {
  const data = (await fetchJson(
    `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`
  )) as { jobs: Array<Record<string, any>> };
  return (data.jobs ?? []).map((j) => ({
    source: `ats:greenhouse:${slug}`,
    sourceId: String(j.id),
    title: String(j.title ?? ""),
    company: slug,
    location: String(j.location?.name ?? ""),
    url: String(j.absolute_url ?? ""),
    description: strip(String(j.content ?? "")).slice(0, DESCRIPTION_CHARS),
    postedAt: j.updated_at,
  }));
}

async function lever(slug: string): Promise<RawJob[]> {
  const data = (await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`)) as Array<
    Record<string, any>
  >;
  return (data ?? []).map((j) => ({
    source: `ats:lever:${slug}`,
    sourceId: String(j.id ?? ""),
    title: String(j.text ?? ""),
    company: slug,
    location: [j.categories?.location, j.workplaceType].filter(Boolean).join(", "),
    url: String(j.hostedUrl ?? ""),
    description: String(j.descriptionPlain ?? "").slice(0, DESCRIPTION_CHARS),
    postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
  }));
}

async function ashby(slug: string): Promise<RawJob[]> {
  const data = (await fetchJson(
    `https://api.ashbyhq.com/posting-api/job-board/${slug}`
  )) as { jobs: Array<Record<string, any>> };
  return (data.jobs ?? []).map((j) => ({
    source: `ats:ashby:${slug}`,
    sourceId: String(j.id ?? ""),
    title: String(j.title ?? ""),
    company: slug,
    location: [j.location, j.isRemote ? "Remote" : ""].filter(Boolean).join(", "),
    url: String(j.jobUrl ?? j.applyUrl ?? ""),
    description: String(j.descriptionPlain ?? "").slice(0, DESCRIPTION_CHARS),
    postedAt: j.publishedAt,
  }));
}

export async function collectAts(): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  const boards: Array<[string, (slug: string) => Promise<RawJob[]>, string[]]> = [
    ["greenhouse", greenhouse, config.atsWatchlist.greenhouse],
    ["lever", lever, config.atsWatchlist.lever],
    ["ashby", ashby, config.atsWatchlist.ashby],
  ];

  for (const [kind, fetcher, slugs] of boards) {
    for (const slug of slugs) {
      try {
        const found = await fetcher(slug);
        jobs.push(...found);
      } catch (e) {
        log.warn(`${kind}:${slug} failed: ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
      }

      await new Promise((r) => setTimeout(r, BOARD_THROTTLE_MS));
    }
  }

  return jobs;
}
