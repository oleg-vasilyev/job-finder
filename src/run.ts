import { collectAll } from "./features/sources/collect.ts";
import { jobSources } from "./features/sources/registry.ts";
import { enrichNew } from "./features/sources/enrich.ts";
import { scoreNew } from "./features/scoring/score.ts";
import { syncBoard } from "./features/board/board.ts";
import { makePackages } from "./features/application/package.ts";
import { sendRunDigest } from "./features/digest/digest.ts";
import { config } from "./shared/config.ts";
import { runs } from "./shared/repository/index.ts";
import { createLogger } from "./shared/logger.ts";


const log = createLogger("pipeline");

log.info("run started");

// One radar pass. These stages are strictly ordered because each one picks up
// what the previous one wrote — the handoff is database state, not return
// values, which is why it doesn't look like a dependency:
//
//   collect   inserts jobs as status 'new'
//   enrich    fills descriptions of the 'new' LinkedIn ones
//   score     reads 'new' → writes 'scored' | 'archived'
//   board     reads 'scored' → publishes a card, writes 'on_board'
//   package   reads 'on_board' above the threshold
//
// Running these concurrently would make each stage query before the previous
// had written, so the run would quietly do nothing. Parallelism lives one level
// down, inside collectAll(), where the sources are genuinely independent.
const collected = await collectAll(jobSources, config.titleFilter);
await enrichNew();
const { scored, archived } = await scoreNew();
const boarded = await syncBoard();
const packaged = await makePackages();

// The pass is recorded before the digest goes out: the morning report reads
// these rows, and a failure to reach Telegram must not lose the numbers.
runs.record({ ...collected, boarded: boarded.length });

await sendRunDigest({ newJobs: collected.added, scored, archived, boarded, packaged });

log.info("run finished");
