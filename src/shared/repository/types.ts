import type { RawJob } from "#shared/jobs/job-types.ts";


// One row of the jobs table, as stored (snake_case columns).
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
  status: string;
  score: number | null;
  score_json: string | null;
  trello_card_id: string | null;
  package_dir: string | null;
  applied_at: string | null;
  approval_notified_at: string | null;
}

// Narrow projections — what each caller actually needs, nothing more.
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

// How many jobs sit in each status — the shape `npm run tools -- list` reports.
export interface StatusCount {
  status: string;
  count: number;
}

// The contract every feature codes against. Nothing here mentions SQL or
// SQLite — swapping the storage engine means writing one new implementation.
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
  awaitingApprovalByCard(cardId: string): JobRecord | undefined;

  onBoard(): BoardListing[];
  archived(): ArchivedListing[];
  countsByStatus(): StatusCount[];

  insert(job: RawJob): boolean;
  saveScore(id: number, score: number, scoreJson: string, status: string): void;
  saveDescription(id: number, description: string): void;
  savePackageDir(id: number, packageDir: string): void;
  attachCard(id: number, cardId: string): void;
  setStatus(id: number, status: string): void;
  markApplied(id: number): void;
  markApprovalNotified(id: number): void;
  clearApprovalFlagExcept(cardIds: string[]): void;
}

// Dedup ledger for the Gmail monitor.
export interface MailRepository {
  wasProcessed(messageId: string): boolean;
  markProcessed(messageId: string): void;
}

// What one radar pass looked at, and what survived each narrowing step.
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

  // Everything recorded at or after the given ISO timestamp, summed up.
  totalsSince(since: string): RunTotals;
}

// Values that must survive a restart. Kept deliberately tiny.
export interface BotStateRepository {
  get(key: string): string | undefined;
  set(key: string, value: string): void;
}
