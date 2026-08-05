import { collectAll } from "#sources/collect.ts";
import { jobSources } from "#sources/registry.ts";
import { enrichNew } from "#sources/io/enrich.ts";
import { scoreNew } from "#scoring/score.ts";
import { syncBoard } from "#board/board.ts";
import { makePackages } from "#application/package.ts";
import { sendRunDigest } from "#digest/digest.ts";
import { config } from "#shared/config/config-instance.ts";
import { runs } from "#shared/repository/repository-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";


const log = createLogger("pipeline");

log.info("run started");

const collected = await collectAll(jobSources, config.titleFilter);
await enrichNew();
const { scored, archived } = await scoreNew();
const boarded = await syncBoard();
const packaged = await makePackages();

runs.record({ ...collected, boarded: boarded.length });

await sendRunDigest({ newJobs: collected.added, scored, archived, boarded, packaged });

log.info("run finished");
