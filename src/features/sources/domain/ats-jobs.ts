import { collapseWhitespace, decodeEntities, stripTags } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


// Cap a stored description so a single posting can't bloat the database.
const DESCRIPTION_CHARS = 8000;

type Posting = Record<string, unknown>;

const listOf = (payload: unknown, key?: string): Posting[] => {
  const listed = key === undefined ? payload : (payload as Record<string, unknown>)?.[key];

  return Array.isArray(listed) ? (listed as Posting[]) : [];
};

const asText = (value: unknown): string => (value === undefined || value === null ? "" : String(value));

const asOptionalText = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const nested = (posting: Posting, key: string, field: string): unknown =>
  (posting[key] as Record<string, unknown> | undefined)?.[field];

// Greenhouse ships its description as HTML with entities encoded inside it,
// and this decodes *before* stripping tags — which is the order the collector
// has always used, so it is the order kept here. It costs something: a posting
// that writes `&lt;canvas&gt;` has that decoded to `<canvas>` and then removed
// as if it were markup, so the word never reaches the scorer.
// `plainText()` strips first for exactly that reason; switching this to it
// would change what gets stored, which is not this phase's business.
const greenhouseDescription = (posting: Posting): string =>
  collapseWhitespace(stripTags(decodeEntities(asText(posting["content"])))).slice(
    0,
    DESCRIPTION_CHARS
  );

export function toGreenhouseJobs(payload: unknown, slug: string): RawJob[] {
  return listOf(payload, "jobs").map((posting) => ({
    source: `ats:greenhouse:${slug}`,
    sourceId: asText(posting["id"]),
    title: asText(posting["title"]),
    company: slug,
    location: asText(nested(posting, "location", "name")),
    url: asText(posting["absolute_url"]),
    description: greenhouseDescription(posting),
    postedAt: asOptionalText(posting["updated_at"]),
  }));
}

export function toLeverJobs(payload: unknown, slug: string): RawJob[] {
  return listOf(payload).map((posting) => ({
    source: `ats:lever:${slug}`,
    sourceId: asText(posting["id"]),
    title: asText(posting["text"]),
    company: slug,
    location: [nested(posting, "categories", "location"), posting["workplaceType"]]
      .filter(Boolean)
      .join(", "),
    url: asText(posting["hostedUrl"]),
    description: asText(posting["descriptionPlain"]).slice(0, DESCRIPTION_CHARS),
    postedAt: posting["createdAt"]
      ? new Date(posting["createdAt"] as number).toISOString()
      : undefined,
  }));
}

export function toAshbyJobs(payload: unknown, slug: string): RawJob[] {
  return listOf(payload, "jobs").map((posting) => ({
    source: `ats:ashby:${slug}`,
    sourceId: asText(posting["id"]),
    title: asText(posting["title"]),
    company: slug,
    location: [posting["location"], posting["isRemote"] ? "Remote" : ""].filter(Boolean).join(", "),
    url: asText(posting["jobUrl"] ?? posting["applyUrl"]),
    description: asText(posting["descriptionPlain"]).slice(0, DESCRIPTION_CHARS),
    postedAt: asOptionalText(posting["publishedAt"]),
  }));
}
