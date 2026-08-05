import {
  sqliteBotStateRepository,
  sqliteJobsRepository,
  sqliteMailRepository,
  sqliteRunsRepository,
} from "#shared/repository/sqlite-repository.ts";
import type {
  BotStateRepository,
  JobsRepository,
  MailRepository,
  RunsRepository,
} from "#shared/repository/repository-contract.ts";


// Composition point: the only place that picks a concrete implementation.
// Features import `jobs` / `mail` and see nothing but the interface, so
// swapping storage means adding one file and changing these two lines.
export const jobs: JobsRepository = sqliteJobsRepository;
export const mail: MailRepository = sqliteMailRepository;
export const runs: RunsRepository = sqliteRunsRepository;
export const botState: BotStateRepository = sqliteBotStateRepository;

export type {
  ActiveApplication,
  ArchivedListing,
  BoardCandidate,
  BoardListing,
  BotStateRepository,
  EnrichTarget,
  JobRecord,
  JobsRepository,
  JobSummary,
  MailRepository,
  ReviewCard,
  RunsRepository,
  RunStats,
  RunTotals,
  ScorableJob,
  StatusCount,
} from "#shared/repository/repository-contract.ts";
