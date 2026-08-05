import { collapseWhitespace, decodeEntities, stripTags } from "#shared/text/html-text.ts";
import { asRecord, asText, asWritten } from "#shared/parsing/parsed-values.ts";
import { DESCRIPTION_CHARS } from "#shared/jobs/description-cap.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


type Posting = Record<string, unknown>;

const listOf = (payload: unknown, key?: string): Posting[] => {
  const listed = key === undefined ? payload : asRecord(payload)[key];

  return Array.isArray(listed) ? (listed as Posting[]) : [];
};

const nested = (posting: Posting, key: string, field: string): unknown =>
  asRecord(posting[key])[field];

const greenhouseDescription = (posting: Posting): string =>
  collapseWhitespace(stripTags(decodeEntities(asWritten(posting["content"])))).slice(
    0,
    DESCRIPTION_CHARS
  );

export function toGreenhouseJobs(payload: unknown, slug: string): RawJob[] {
  return listOf(payload, "jobs").map((posting) => ({
    source: `ats:greenhouse:${slug}`,
    sourceId: asWritten(posting["id"]),
    title: asWritten(posting["title"]),
    company: slug,
    location: asWritten(nested(posting, "location", "name")),
    url: asWritten(posting["absolute_url"]),
    description: greenhouseDescription(posting),
    postedAt: asText(posting["updated_at"]),
  }));
}

export function toLeverJobs(payload: unknown, slug: string): RawJob[] {
  return listOf(payload).map((posting) => ({
    source: `ats:lever:${slug}`,
    sourceId: asWritten(posting["id"]),
    title: asWritten(posting["text"]),
    company: slug,
    location: [nested(posting, "categories", "location"), posting["workplaceType"]]
      .filter(Boolean)
      .join(", "),
    url: asWritten(posting["hostedUrl"]),
    description: asWritten(posting["descriptionPlain"]).slice(0, DESCRIPTION_CHARS),
    postedAt: posting["createdAt"]
      ? new Date(posting["createdAt"] as number).toISOString()
      : undefined,
  }));
}

export function toAshbyJobs(payload: unknown, slug: string): RawJob[] {
  return listOf(payload, "jobs").map((posting) => ({
    source: `ats:ashby:${slug}`,
    sourceId: asWritten(posting["id"]),
    title: asWritten(posting["title"]),
    company: slug,
    location: [posting["location"], posting["isRemote"] ? "Remote" : ""].filter(Boolean).join(", "),
    url: asWritten(posting["jobUrl"] ?? posting["applyUrl"]),
    description: asWritten(posting["descriptionPlain"]).slice(0, DESCRIPTION_CHARS),
    postedAt: asText(posting["publishedAt"]),
  }));
}
