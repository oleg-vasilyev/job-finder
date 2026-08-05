import { pathToFileURL } from "node:url";
import { jobs } from "#shared/repository/repository-instance.ts";
import { fetchText } from "#shared/http/fetch-retry.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { extractDescription } from "#sources/domain/linkedin-description.ts";


const log = createLogger("enrich");

const DEFAULT_LIMIT = 40;

const THROTTLE_MIN_MS = 3000;
const THROTTLE_JITTER_MS = 2500;

export async function enrichNew(limit = DEFAULT_LIMIT): Promise<number> {
  const rows = jobs.needingDescription(limit);

  let enriched = 0;
  for (const row of rows) {
    try {
      const description = extractDescription(await fetchText(row.url));
      if (description) {
        jobs.saveDescription(row.id, description);
        enriched++;
      }
    } catch (e) {
      log.warn(`#${row.id} failed: ${(e as Error).message}`);
    }

    await sleep(THROTTLE_MIN_MS + Math.random() * THROTTLE_JITTER_MS);
  }

  log.info(`${enriched}/${rows.length} descriptions fetched`);

  return enriched;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await enrichNew();
}
