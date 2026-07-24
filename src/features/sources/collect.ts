import { pathToFileURL } from "node:url";
import { jobs } from "../../shared/repository/index.ts";
import { config } from "../../shared/config.ts";
import { collectRemotive } from "./remotive.ts";
import { collectRemoteOk } from "./remoteok.ts";
import { collectLinkedInGuest } from "./linkedin-guest.ts";
import { collectAts } from "./ats.ts";
import { createLogger } from "../../shared/logger.ts";
import type { RawJob } from "../../shared/types.ts";


const log = createLogger("collect");

function passesTitleFilter(job: RawJob): boolean {
  const haystack = `${job.title} ${(job.tags ?? []).join(" ")}`;
  if (config.titleFilter.exclude.some((re) => re.test(haystack))) {
    return false;
  }

  return config.titleFilter.include.some((re) => re.test(haystack));
}

const collectors: Array<[string, () => Promise<RawJob[]>]> = [
  // WeWorkRemotely dropped: you can't apply there for free (Oleg's feedback).
  ["remotive", collectRemotive],
  ["remoteok", collectRemoteOk],
  ["linkedin-guest", collectLinkedInGuest],
  ["ats-watchlist", collectAts],
];

export async function collectAll(): Promise<number> {
  let totalNew = 0;

  for (const [name, collect] of collectors) {
    try {
      const raw = await collect();
      const relevant = raw.filter(passesTitleFilter);

      let added = 0;
      for (const job of relevant) {
        if (jobs.insert(job)) {
          added++;
        }
      }
      totalNew += added;

      log.info(`${name}: fetched ${raw.length}, relevant ${relevant.length}, new ${added}`);
    } catch (e) {
      log.error(`${name}: failed — ${(e as Error).message}`);
    }
  }

  log.info(`total new jobs: ${totalNew}`);
  return totalNew;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await collectAll();
}
