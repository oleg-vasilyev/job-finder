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
import { RunExit } from "#shared/pipeline/run-exit.ts";


const log = createLogger("pipeline");

log.info("run started");

const collected = await collectAll(jobSources, config.titleFilter);
await enrichNew();
const { scored, archived, failedBatches } = await scoreNew();
const board = await syncBoard();
const packaged = await makePackages();

runs.record({ ...collected, boarded: board.boarded.length });

await sendRunDigest({
  newJobs: collected.added,
  scored,
  archived,
  boarded: board.boarded,
  packaged: packaged.made,
});

log.info("run finished");

const failures =
  collected.failedSources + collected.unstorable + failedBatches + board.failed + packaged.failed;
if (failures > 0) {
  log.error(`${failures} stage failure(s) this run — the errors above say which`);
  process.exitCode = RunExit.StageFailed;
}
