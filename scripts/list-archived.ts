import { jobs } from "#shared/repository/repository-instance.ts";


// The scorer's own sentence on why the job was archived, when it stored one.
const summaryOf = (scoreJson: string | null): string => {
  try {
    const parsed = JSON.parse(scoreJson ?? "{}") as { summary?: string };
    return parsed.summary ?? "";
  } catch {
    return "";
  }
};

for (const job of jobs.archived()) {
  console.log(
    `${job.score} | ${job.title} | ${job.company} | ${job.location} | ${summaryOf(job.score_json)}`
  );
}
