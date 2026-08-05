import { jobs } from "#shared/repository/repository-instance.ts";


for (const job of jobs.onBoard()) {
  console.log(`${job.score} | ${job.title} | ${job.company} | ${job.location}`);
}

console.log("---");

for (const tally of jobs.countsByStatus()) {
  console.log(tally.status, tally.count);
}
