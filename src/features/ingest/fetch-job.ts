import { fetchJson, fetchText } from "#shared/http/fetch-retry.ts";
import { fetchLinkedInJob } from "#shared/linkedin/linkedin-job-fetch.ts";
import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { createLogger } from "#shared/logging/logger.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const log = createLogger("fetch-job");

// Cap a stored description so a single posting can't bloat the DB.
const DESCRIPTION_CHARS = 8000;

// How much of an unknown page's text to hand to Claude for extraction.
const PAGE_CHARS = 12000;

// How much of an error message to keep in the log line.
const ERROR_TRUNC = 120;

const clean = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br[^>]*>|<\/li>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

async function fromLever(url: string): Promise<RawJob | null> {
  const match = url.match(/lever\.co\/([^/]+)\/([0-9a-f-]{36})/i);
  const company = match?.[1];
  const id = match?.[2];
  if (!company || !id) {
    return null;
  }

  const j = (await fetchJson(`https://api.lever.co/v0/postings/${company}/${id}`)) as Record<string, any>;

  // categories.team is the internal team ("Engineering"), not the employer —
  // take the company name from the board slug instead.
  return {
    source: "manual:lever",
    sourceId: id,
    title: String(j.text ?? ""),
    company: company.charAt(0).toUpperCase() + company.slice(1),
    location: [j.categories?.location, j.workplaceType].filter(Boolean).join(", "),
    url: String(j.hostedUrl ?? url),
    description: String(j.descriptionPlain ?? "").slice(0, DESCRIPTION_CHARS),
    tags: [j.categories?.team, j.categories?.department].filter(Boolean),
    postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
  };
}

async function fromGreenhouse(url: string): Promise<RawJob | null> {
  const match = url.match(/greenhouse\.io\/([^/]+)\/jobs\/(\d+)/i);
  const company = match?.[1];
  const id = match?.[2];
  if (!company || !id) {
    return null;
  }

  const j = (await fetchJson(
    `https://boards-api.greenhouse.io/v1/boards/${company}/jobs/${id}`
  )) as Record<string, any>;
  return {
    source: "manual:greenhouse",
    sourceId: id,
    title: String(j.title ?? ""),
    company,
    location: String(j.location?.name ?? ""),
    url: String(j.absolute_url ?? url),
    description: clean(String(j.content ?? "")).slice(0, DESCRIPTION_CHARS),
    postedAt: j.updated_at,
  };
}

async function fromAshby(url: string): Promise<RawJob | null> {
  const match = url.match(/ashbyhq\.com\/([^/]+)\/([0-9a-f-]{36})/i);
  const company = match?.[1];
  const id = match?.[2];
  if (!company || !id) {
    return null;
  }

  const data = (await fetchJson(
    `https://api.ashbyhq.com/posting-api/job-board/${company}`
  )) as { jobs: Array<Record<string, any>> };
  const j = (data.jobs ?? []).find((x) => String(x.id) === id);
  if (!j) {
    return null;
  }

  return {
    source: "manual:ashby",
    sourceId: id,
    title: String(j.title ?? ""),
    company,
    location: [j.location, j.isRemote ? "Remote" : ""].filter(Boolean).join(", "),
    url: String(j.jobUrl ?? url),
    description: String(j.descriptionPlain ?? "").slice(0, DESCRIPTION_CHARS),
    postedAt: j.publishedAt,
  };
}

async function fromLinkedIn(url: string): Promise<RawJob | null> {
  const id = url.match(/linkedin\.com\/jobs\/view\/(?:[^/]*-)?(\d+)/i)?.[1];
  if (!id) {
    return null;
  }

  const job = await fetchLinkedInJob(id);
  return job ? { ...job, source: "manual:linkedin" } : null;
}

// Unknown site: fetch the page and ask Claude to extract the fields.
async function fromGenericPage(url: string): Promise<RawJob> {
  const text = clean(await fetchText(url)).slice(0, PAGE_CHARS);
  const reply = askClaude(
    `This is the text of a job-posting page. Return ONLY a JSON object with these fields:
{"title":"...","company":"...","location":"...","description":"the full job posting: responsibilities, requirements, stack, terms"}

Invent nothing: if a field is not on the page, use an empty string. "description" must contain the actual posting text, not a summary.

<page url="${url}">
${text}
</page>`
  );
  const parsed = parseJsonReply(reply) as Record<string, string>;
  return {
    source: "manual:web",
    title: parsed.title ?? "",
    company: parsed.company ?? "",
    location: parsed.location ?? "",
    url,
    description: (parsed.description ?? "").slice(0, DESCRIPTION_CHARS),
  };
}

export async function fetchJobByUrl(rawUrl: string): Promise<RawJob> {
  const trimmed = rawUrl.trim();
  const url = trimmed.split("?")[0] ?? trimmed;
  for (const fetcher of [fromLever, fromGreenhouse, fromAshby, fromLinkedIn]) {
    try {
      const job = await fetcher(url);
      if (job?.title) {
        return job;
      }
    } catch (e) {
      log.warn(`${fetcher.name} failed — ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
    }
  }

  return fromGenericPage(url);
}
