import { nullableNum, nullableText, num, text } from "#shared/repository/column-values.ts";
import { fingerprint } from "#shared/repository/job-fingerprint.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";
import type {
  ActiveApplication,
  ArchivedListing,
  BoardCandidate,
  BoardListing,
  EnrichTarget,
  JobRecord,
  JobSummary,
  ReviewCard,
  RunTotals,
  ScorableJob,
  StatusCount,
} from "#shared/repository/repository-contract.ts";


export type Row = Record<string, unknown>;

// Cap a stored description so a single posting can't bloat the database.
const DESCRIPTION_CHARS = 8000;

export const toJobRecord = (row: Row): JobRecord => ({
  id: num(row["id"]),
  fingerprint: text(row["fingerprint"]),
  source: text(row["source"]),
  source_id: nullableText(row["source_id"]),
  title: text(row["title"]),
  company: text(row["company"]),
  location: text(row["location"]),
  url: text(row["url"]),
  description: text(row["description"]),
  salary: text(row["salary"]),
  tags: text(row["tags"]),
  posted_at: nullableText(row["posted_at"]),
  found_at: text(row["found_at"]),
  status: text(row["status"]),
  score: nullableNum(row["score"]),
  score_json: nullableText(row["score_json"]),
  trello_card_id: nullableText(row["trello_card_id"]),
  package_dir: nullableText(row["package_dir"]),
  applied_at: nullableText(row["applied_at"]),
  approval_notified_at: nullableText(row["approval_notified_at"]),
});

export const toScorableJob = (row: Row): ScorableJob => ({
  id: num(row["id"]),
  title: text(row["title"]),
  company: text(row["company"]),
  location: text(row["location"]),
  salary: text(row["salary"]),
  tags: text(row["tags"]),
  description: text(row["description"]),
});

export const toBoardCandidate = (row: Row): BoardCandidate => ({
  id: num(row["id"]),
  title: text(row["title"]),
  company: text(row["company"]),
  location: text(row["location"]),
  salary: text(row["salary"]),
  url: text(row["url"]),
  source: text(row["source"]),
  score: nullableNum(row["score"]),
  score_json: nullableText(row["score_json"]),
});

export const toReviewCard = (row: Row): ReviewCard => ({
  id: num(row["id"]),
  title: text(row["title"]),
  company: text(row["company"]),
  location: text(row["location"]),
  score: nullableNum(row["score"]),
  score_json: nullableText(row["score_json"]),
  url: text(row["url"]),
  trello_card_id: nullableText(row["trello_card_id"]),
});

export const toJobSummary = (row: Row): JobSummary => ({
  id: num(row["id"]),
  title: text(row["title"]),
  company: text(row["company"]),
  status: text(row["status"]),
});

export const toEnrichTarget = (row: Row): EnrichTarget => ({
  id: num(row["id"]),
  url: text(row["url"]),
});

export const toActiveApplication = (row: Row): ActiveApplication => ({
  id: num(row["id"]),
  title: text(row["title"]),
  company: text(row["company"]),
});

export const toBoardListing = (row: Row): BoardListing => ({
  id: num(row["id"]),
  title: text(row["title"]),
  company: text(row["company"]),
  location: text(row["location"]),
  score: nullableNum(row["score"]),
});

export const toArchivedListing = (row: Row): ArchivedListing => ({
  title: text(row["title"]),
  company: text(row["company"]),
  location: text(row["location"]),
  score: nullableNum(row["score"]),
  score_json: nullableText(row["score_json"]),
});

export const toStatusCount = (row: Row): StatusCount => ({
  status: text(row["status"]),
  count: num(row["count"]),
});

export const toRunTotals = (row: Row | undefined): RunTotals => ({
  passes: num(row?.["passes"]),
  fetched: num(row?.["fetched"]),
  relevant: num(row?.["relevant"]),
  added: num(row?.["added"]),
  boarded: num(row?.["boarded"]),
});

// The write direction: what an incoming posting becomes on its way into the
// row. Trimming happens here because two sources pad the same title
// differently, and the description is capped so one posting cannot bloat the
// file.
export const toInsertValues = (job: RawJob): readonly (string | null)[] => [
  fingerprint(job),
  job.source,
  job.sourceId ?? null,
  job.title.trim(),
  job.company.trim(),
  job.location?.trim() ?? "",
  job.url,
  (job.description ?? "").slice(0, DESCRIPTION_CHARS),
  job.salary ?? "",
  (job.tags ?? []).join(","),
  job.postedAt ?? null,
];
