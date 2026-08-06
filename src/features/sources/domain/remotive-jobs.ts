import { JobSource } from "#shared/jobs/job-states.ts";
import { asRecord, asString, asStrings, asText, asWritten } from "#shared/parsing/parsed-values.ts";
import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const ANYWHERE = "Remote";

const listedIn = (payload: unknown): unknown[] => {
  const listed = asRecord(payload)["jobs"];

  return Array.isArray(listed) ? listed : [];
};

const sourceIdOf = (value: unknown): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : String(value);

const descriptionOf = (value: unknown): string | undefined => {
  const html = asWritten(value);

  return html ? collapseWhitespace(stripTags(html)) : undefined;
};

export function toRemotiveJobs(payload: unknown): RawJob[] {
  return listedIn(payload)
    .map(asRecord)
    .filter((job) => asWritten(job["title"]) !== "" && asWritten(job["url"]) !== "")
    .map((job) => ({
      source: JobSource.Remotive,
      sourceId: sourceIdOf(job["id"]),
      title: asWritten(job["title"]),
      company: asWritten(job["company_name"]),
      location: asString(job["candidate_required_location"], ANYWHERE),
      url: asWritten(job["url"]),
      description: descriptionOf(job["description"]),
      salary: asString(job["salary"], ""),
      tags: asStrings(job["tags"]),
      postedAt: asText(job["publication_date"]),
    }));
}
