import {
  sqliteBotStateRepository,
  sqliteJobsRepository,
  sqliteMailRepository,
  sqliteRunsRepository,
} from "./sqlite.ts";
import type {
  BotStateRepository,
  JobsRepository,
  MailRepository,
  RunsRepository,
} from "./types.ts";


// Composition point: the only place that picks a concrete implementation.
// Features import `jobs` / `mail` and see nothing but the interface, so
// swapping storage means adding one file and changing these two lines.
export const jobs: JobsRepository = sqliteJobsRepository;
export const mail: MailRepository = sqliteMailRepository;
export const runs: RunsRepository = sqliteRunsRepository;
export const botState: BotStateRepository = sqliteBotStateRepository;

export type {
  ActiveApplication,
  BoardCandidate,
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
} from "./types.ts";
