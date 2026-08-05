import { collectRemotive } from "#sources/remotive.ts";
import { collectRemoteOk } from "#sources/remoteok.ts";
import { collectLinkedInGuest } from "#sources/linkedin-guest.ts";
import { collectAts } from "#sources/ats.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


export interface JobSource {
  name: string;
  collect(): Promise<RawJob[]>;
}

// The catalogue of places we look. Adding a source means writing its collector
// and listing it here — nothing else in the pipeline changes.
export const jobSources: JobSource[] = [
  // WeWorkRemotely dropped: you can't apply there for free (Oleg's feedback).
  { name: "remotive", collect: collectRemotive },
  { name: "remoteok", collect: collectRemoteOk },
  { name: "linkedin-guest", collect: collectLinkedInGuest },
  { name: "ats-watchlist", collect: collectAts },
];
