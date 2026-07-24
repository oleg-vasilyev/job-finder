import { collectAll } from "./features/sources/collect.ts";
import { enrichNew } from "./features/sources/enrich.ts";
import { scoreNew } from "./features/scoring/score.ts";
import { syncBoard } from "./features/board/board.ts";
import { makePackages } from "./features/application/package.ts";
import { sendRunDigest } from "./features/digest/digest.ts";
import { createLogger } from "./shared/logger.ts";


const log = createLogger("pipeline");

log.info("run started");

// One radar pass: find jobs, fill in their descriptions, score them, publish
// the keepers to the board, prepare application packages, then report.
const newJobs = await collectAll();
await enrichNew();
const { scored, archived } = await scoreNew();
const boarded = await syncBoard();
const packaged = await makePackages();

await sendRunDigest({ newJobs, scored, archived, boarded, packaged });

log.info("run finished");
