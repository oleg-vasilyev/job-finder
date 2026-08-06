import type { JobStatus } from "#shared/jobs/job-states.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


export interface JobRecord {
  id: number;
  fingerprint: string;
  source: string;
  source_id: string | null;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  salary: string;
  tags: string;
  posted_at: string | null;
  found_at: string;
  status: JobStatus;
  score: number | null;
  score_json: string | null;
  trello_card_id: string | null;
  package_dir: string | null;
  applied_at: string | null;
  approval_notified_at: string | null;
}

export type ScorableJob = Pick<
  JobRecord,
  "id" | "title" | "company" | "location" | "salary" | "tags" | "description"
>;
export type BoardCandidate = Pick<
  JobRecord,
  "id" | "title" | "company" | "location" | "salary" | "url" | "source" | "score" | "score_json"
>;
export type ReviewCard = Pick<
  JobRecord,
  "id" | "title" | "company" | "location" | "score" | "score_json" | "url" | "trello_card_id"
>;
export type JobSummary = Pick<JobRecord, "id" | "title" | "company" | "status">;
export type EnrichTarget = Pick<JobRecord, "id" | "url">;
export type ActiveApplication = Pick<JobRecord, "id" | "title" | "company">;
export type BoardListing = Pick<JobRecord, "id" | "title" | "company" | "location" | "score">;
export type ArchivedListing = Pick<
  JobRecord,
  "title" | "company" | "location" | "score" | "score_json"
>;

export interface StatusCount {
  status: JobStatus;
  count: number;
}

export interface JobsRepository {
  byId(id: number): JobRecord | undefined;
  findByUrl(url: string): JobSummary | undefined;
  latestIdByUrl(url: string): number | undefined;
  existsFromLinkedIn(linkedInJobId: string): boolean;

  unscored(): ScorableJob[];
  scorableById(id: number): ScorableJob | undefined;
  scoreJson(id: number): string | undefined;

  readyForBoard(): BoardCandidate[];
  readyForPackaging(minScore: number): JobRecord[];
  needingDescription(limit: number): EnrichTarget[];
  activeApplications(limit: number): ActiveApplication[];

  byCardIds(cardIds: Set<string>): ReviewCard[];
  countOnBoard(): number;
  countAll(): number;
  awaitingApprovalByCard(cardId: string): JobRecord | undefined;

  onBoard(): BoardListing[];
  archived(): ArchivedListing[];
  countsByStatus(): StatusCount[];

  insert(job: RawJob): boolean;
  saveScore(id: number, score: number, scoreJson: string, status: JobStatus): void;
  saveDescription(id: number, description: string): void;
  savePackageDir(id: number, packageDir: string): void;
  attachCard(id: number, cardId: string): void;
  setStatus(id: number, status: JobStatus): void;
  markApplied(id: number): void;
  markApprovalNotified(id: number): void;
  clearApprovalFlagExcept(cardIds: string[]): void;
}

export interface MailRepository {
  wasProcessed(messageId: string): boolean;
  markProcessed(messageId: string): void;
}

export interface RunStats {
  fetched: number;
  relevant: number;
  added: number;
  boarded: number;
}

export interface RunTotals extends RunStats {
  passes: number;
}

export interface RunsRepository {
  record(stats: RunStats): void;

  totalsSince(since: string): RunTotals;
}

export interface BotStateRepository {
  get(key: string): string | undefined;
  set(key: string, value: string): void;
}
