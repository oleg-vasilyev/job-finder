import { asRecord, asText } from "#shared/parsing/parsed-values.ts";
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

// Each board answers with its own JSON, none of it under our control, so every
// field is read defensively rather than declared and hoped for.
const text = (value: unknown): string => asText(value) ?? "";

const joined = (values: unknown[]): string => values.filter(Boolean).map(String).join(", ");

// Lever dates its postings with a millisecond timestamp; the other two send an
// ISO string. Anything else is treated as no date at all.
const postedAt = (value: unknown): string | undefined => {
  if (typeof value !== "number" && typeof value !== "string") {
    return undefined;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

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

  const posting = asRecord(await fetchJson(`https://api.lever.co/v0/postings/${company}/${id}`));
  const categories = asRecord(posting["categories"]);

  // categories.team is the internal team ("Engineering"), not the employer —
  // take the company name from the board slug instead.
  return {
    source: "manual:lever",
    sourceId: id,
    title: text(posting["text"]),
    company: company.charAt(0).toUpperCase() + company.slice(1),
    location: joined([categories["location"], posting["workplaceType"]]),
    url: text(posting["hostedUrl"]) || url,
    description: text(posting["descriptionPlain"]).slice(0, DESCRIPTION_CHARS),
    tags: [categories["team"], categories["department"]].filter(Boolean).map(String),
    postedAt: postedAt(posting["createdAt"]),
  };
}

async function fromGreenhouse(url: string): Promise<RawJob | null> {
  const match = url.match(/greenhouse\.io\/([^/]+)\/jobs\/(\d+)/i);
  const company = match?.[1];
  const id = match?.[2];
  if (!company || !id) {
    return null;
  }

  const posting = asRecord(
    await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${company}/jobs/${id}`)
  );

  return {
    source: "manual:greenhouse",
    sourceId: id,
    title: text(posting["title"]),
    company,
    location: text(asRecord(posting["location"])["name"]),
    url: text(posting["absolute_url"]) || url,
    description: clean(text(posting["content"])).slice(0, DESCRIPTION_CHARS),
    postedAt: asText(posting["updated_at"]),
  };
}

async function fromAshby(url: string): Promise<RawJob | null> {
  const match = url.match(/ashbyhq\.com\/([^/]+)\/([0-9a-f-]{36})/i);
  const company = match?.[1];
  const id = match?.[2];
  if (!company || !id) {
    return null;
  }

  const board = asRecord(await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${company}`));
  const listed = Array.isArray(board["jobs"]) ? board["jobs"] : [];
  const posting = listed.map(asRecord).find((entry) => String(entry["id"]) === id);
  if (!posting) {
    return null;
  }

  return {
    source: "manual:ashby",
    sourceId: id,
    title: text(posting["title"]),
    company,
    location: joined([posting["location"], posting["isRemote"] ? "Remote" : ""]),
    url: text(posting["jobUrl"]) || url,
    description: text(posting["descriptionPlain"]).slice(0, DESCRIPTION_CHARS),
    postedAt: asText(posting["publishedAt"]),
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
