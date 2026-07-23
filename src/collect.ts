import { pathToFileURL } from "node:url";
import { insertJob } from "./db.ts";
import { config } from "./config.ts";
import { collectRemotive } from "./collectors/remotive.ts";
import { collectRemoteOk } from "./collectors/remoteok.ts";
import { collectLinkedInGuest } from "./collectors/linkedin-guest.ts";
import { collectAts } from "./collectors/ats.ts";
import type { RawJob } from "./types.ts";

function passesTitleFilter(job: RawJob): boolean {
  const haystack = `${job.title} ${(job.tags ?? []).join(" ")}`;
  if (config.titleFilter.exclude.some((re) => re.test(haystack))) return false;
  return config.titleFilter.include.some((re) => re.test(haystack));
}

const collectors: Array<[string, () => Promise<RawJob[]>]> = [
  // WeWorkRemotely убран: на нём нельзя податься бесплатно (фидбек Олега).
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
      for (const job of relevant) if (insertJob(job)) added++;
      totalNew += added;
      console.log(`${name}: fetched ${raw.length}, relevant ${relevant.length}, new ${added}`);
    } catch (e) {
      console.error(`${name}: FAILED — ${(e as Error).message}`);
    }
  }
  console.log(`total new jobs: ${totalNew}`);
  return totalNew;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await collectAll();
}
