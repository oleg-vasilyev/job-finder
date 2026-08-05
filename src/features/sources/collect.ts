import { pathToFileURL } from "node:url";
import { jobs } from "#shared/repository/repository-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { passesTitleFilter, searchableText, type TitleFilter } from "#shared/title-filter/title-filter.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";
import type { JobSource } from "#sources/registry.ts";


const log = createLogger("collect");

// The funnel one pass went through: everything the sources returned, what the
// title filter kept, and what was not already in the database.
export interface CollectSummary {
  fetched: number;
  relevant: number;
  added: number;
}

export async function collectAll(
  sources: JobSource[],
  titleFilter: TitleFilter
): Promise<CollectSummary> {
  // The sources are independent and hit different hosts, so fetch them
  // concurrently. A failing source yields no jobs instead of sinking the rest.
  const fetched = await Promise.all(
    sources.map(async ({ name, collect }) => {
      try {
        return { name, raw: await collect() };
      } catch (e) {
        log.error(`${name}: failed — ${(e as Error).message}`);
        return { name, raw: [] as RawJob[] };
      }
    })
  );

  // Inserts stay sequential and in a fixed order: SQLite writes are synchronous
  // and this keeps the per-source log deterministic.
  const summary: CollectSummary = { fetched: 0, relevant: 0, added: 0 };
  for (const { name, raw } of fetched) {
    const relevant = raw.filter((job) => passesTitleFilter(searchableText(job), titleFilter));

    let added = 0;
    for (const job of relevant) {
      if (jobs.insert(job)) {
        added++;
      }
    }

    summary.fetched += raw.length;
    summary.relevant += relevant.length;
    summary.added += added;

    log.info(`${name}: fetched ${raw.length}, relevant ${relevant.length}, new ${added}`);
  }

  log.info(`total new jobs: ${summary.added}`);
  return summary;
}

// Standalone run (`npm run tools -- collect`). This block is the composition root, so it
// is the only part of the file that decides where sources and filter come from.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { jobSources } = await import("#sources/registry.ts");
  const { config } = await import("#shared/config/config-instance.ts");

  await collectAll(jobSources, config.titleFilter);
}
