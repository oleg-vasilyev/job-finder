import { pathToFileURL } from "node:url";
import { jobs } from "#shared/repository/repository-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { passesTitleFilter, searchableText, type TitleFilter } from "#shared/title-filter/title-filter.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";
import type { JobCollector } from "#sources/registry.ts";


const log = createLogger("collect");

export interface CollectSummary {
  fetched: number;
  relevant: number;
  added: number;
  failedSources: number;
  unstorable: number;
}

export async function collectAll(
  sources: JobCollector[],
  titleFilter: TitleFilter
): Promise<CollectSummary> {
  const fetched = await Promise.all(
    sources.map(async ({ name, collect }) => {
      try {
        return { name, raw: await collect(), failed: false };
      } catch (e) {
        log.error(`${name}: failed — ${(e as Error).message}`);
        return { name, raw: [] as RawJob[], failed: true };
      }
    })
  );

  const summary: CollectSummary = {
    fetched: 0,
    relevant: 0,
    added: 0,
    failedSources: 0,
    unstorable: 0,
  };
  for (const { name, raw, failed } of fetched) {
    const relevant = raw.filter((job) => passesTitleFilter(searchableText(job), titleFilter));

    let added = 0;
    let unstorable = 0;
    for (const job of relevant) {
      try {
        if (jobs.insert(job)) {
          added++;
        }
      } catch (e) {
        unstorable++;
        log.error(`${name}: could not store ${job.url || job.title} — ${(e as Error).message}`);
      }
    }

    summary.fetched += raw.length;
    summary.relevant += relevant.length;
    summary.added += added;
    summary.failedSources += failed ? 1 : 0;
    summary.unstorable += unstorable;

    log.info(`${name}: fetched ${raw.length}, relevant ${relevant.length}, new ${added}`);
  }

  log.info(`total new jobs: ${summary.added}`);
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { jobSources } = await import("#sources/registry.ts");
  const { config } = await import("#shared/config/config-instance.ts");

  await collectAll(jobSources, config.titleFilter);
}
