import { JobSource } from "#shared/jobs/job-states.ts";
import {
  asNumeric,
  asRecord,
  asString,
  asStrings,
  asText,
  asWritten,
} from "#shared/parsing/parsed-values.ts";
import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const ANYWHERE = "Remote";

const listedIn = (payload: unknown): unknown[] => (Array.isArray(payload) ? payload : []);

const sourceIdOf = (value: unknown): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : String(value);

const descriptionOf = (value: unknown): string | undefined => {
  const html = asWritten(value);

  return html ? collapseWhitespace(stripTags(html)) : undefined;
};

const salaryOf = (job: Record<string, unknown>): string => {
  const least = asNumeric(job["salary_min"]);
  const most = asNumeric(job["salary_max"]);

  return least && most ? `$${String(least)}–$${String(most)}/year` : "";
};

export function toRemoteOkJobs(payload: unknown): RawJob[] {
  return listedIn(payload)
    .map(asRecord)
    .filter((job) => asWritten(job["position"]) !== "" && asWritten(job["url"]) !== "")
    .map((job) => ({
      source: JobSource.RemoteOk,
      sourceId: sourceIdOf(job["id"]),
      title: asWritten(job["position"]),
      company: asWritten(job["company"]),
      location: asString(job["location"], ANYWHERE),
      url: asWritten(job["url"]),
      description: descriptionOf(job["description"]),
      salary: salaryOf(job),
      tags: asStrings(job["tags"]),
      postedAt: asText(job["date"]),
    }));
}
