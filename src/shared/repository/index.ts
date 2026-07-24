import { sqliteJobsRepository, sqliteMailRepository } from "./sqlite.ts";
import type { JobsRepository, MailRepository } from "./types.ts";


// Composition point: the only place that picks a concrete implementation.
// Features import `jobs` / `mail` and see nothing but the interface, so
// swapping storage means adding one file and changing these two lines.
export const jobs: JobsRepository = sqliteJobsRepository;
export const mail: MailRepository = sqliteMailRepository;

export type {
  ActiveApplication,
  BoardCandidate,
  EnrichTarget,
  JobRecord,
  JobsRepository,
  JobSummary,
  MailRepository,
  ReviewCard,
  ScorableJob,
} from "./types.ts";
