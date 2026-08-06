import { JobSource } from "#shared/jobs/job-states.ts";
import { collectRemotive } from "#sources/io/remotive-source.ts";
import { collectRemoteOk } from "#sources/io/remoteok-source.ts";
import { collectLinkedInGuest } from "#sources/io/linkedin-guest-source.ts";
import { collectAts } from "#sources/io/ats-source.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


export interface JobCollector {
  name: string;
  collect(): Promise<RawJob[]>;
}

export const jobSources: JobCollector[] = [
  { name: JobSource.Remotive, collect: collectRemotive },
  { name: JobSource.RemoteOk, collect: collectRemoteOk },
  { name: JobSource.LinkedInGuest, collect: collectLinkedInGuest },
  { name: "ats-watchlist", collect: collectAts },
];
