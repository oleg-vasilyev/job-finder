import { copy } from "#digest/copy.en.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";


const SPOTLIT_JOBS = 6;


export interface RunSummary {
  newJobs: number;
  scored: number;
  archived: number;
  packaged: number;
  boarded: BoardedJob[];
}

export function buildRunDigest(
  summary: RunSummary,
  prepareThreshold: number,
  boardUrl: string
): string {
  return copy.runDigest(
    copy.runHeadline(String(summary.newJobs), String(summary.scored), String(summary.archived)),
    hotSection(summary.boarded, prepareThreshold),
    boardUrl
  );
}

const hotSection = (boarded: BoardedJob[], prepareThreshold: number): string[] => {
  const hot = boarded.filter((job) => job.score >= prepareThreshold).slice(0, SPOTLIT_JOBS);
  if (hot.length === 0) {
    return [];
  }

  return [copy.hotHeading(String(prepareThreshold)), ...hot.map(hotJob)];
};

const hotJob = (job: BoardedJob): string =>
  copy.hotJob(
    String(job.score),
    job.title,
    job.company,
    job.location || copy.locationUnknown,
    job.summary,
    job.url
  );
