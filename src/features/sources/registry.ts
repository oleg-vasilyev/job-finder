import { collectRemotive } from "#sources/io/remotive-source.ts";
import { collectRemoteOk } from "#sources/io/remoteok-source.ts";
import { collectLinkedInGuest } from "#sources/io/linkedin-guest-source.ts";
import { collectAts } from "#sources/io/ats-source.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


export interface JobSource {
  name: string;
  collect(): Promise<RawJob[]>;
}

export const jobSources: JobSource[] = [
  { name: "remotive", collect: collectRemotive },
  { name: "remoteok", collect: collectRemoteOk },
  { name: "linkedin-guest", collect: collectLinkedInGuest },
  { name: "ats-watchlist", collect: collectAts },
];
