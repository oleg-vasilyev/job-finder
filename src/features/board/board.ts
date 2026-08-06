import { pathToFileURL } from "node:url";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { idOf } from "#shared/trello/trello-answers.ts";
import { columnForScore } from "#board/domain/board-column.ts";
import { toScoreAnalysis } from "#board/domain/score-analysis.ts";
import { readBoardLists, requireListId } from "#shared/trello/board-lists.ts";
import { boardCard } from "#board/render/board-card.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";
import type { BoardCandidate } from "#shared/repository/repository-contract.ts";


const log = createLogger("board");

const CARD_THROTTLE_MS = 300;

export interface BoardTally {
  boarded: BoardedJob[];
  failed: number;
}

export async function syncBoard(): Promise<BoardTally> {
  const lists = await readBoardLists();
  const tally: BoardTally = { boarded: [], failed: 0 };

  for (const row of jobs.readyForBoard()) {
    const listName = columnForScore(Number(row.score), config.thresholds.prepare);
    const listId = requireListId(lists, listName);

    try {
      tally.boarded.push(await publish(row, listId, listName));
    } catch (e) {
      tally.failed++;
      log.error(`#${row.id} not published — ${(e as Error).message}`);
    }

    await sleep(CARD_THROTTLE_MS);
  }

  log.info(`${tally.boarded.length} cards created`);

  return tally;
}

async function publish(
  row: BoardCandidate,
  listId: string,
  listName: string
): Promise<BoardedJob> {
  const score = Number(row.score);
  const analysis = toScoreAnalysis(row.score_json);
  const card = boardCard(row, score, analysis);

  const createdId = idOf(
    await trello("/cards", "POST", {
      idList: listId,
      name: card.title,
      desc: card.description,
      pos: "bottom",
    })
  );
  if (!createdId) {
    throw new Error(`Trello answered the card for #${String(row.id)} with no id`);
  }

  jobs.attachCard(row.id, createdId);

  return {
    id: row.id,
    title: row.title,
    company: row.company,
    location: row.location,
    url: row.url,
    score,
    summary: analysis.summary ?? "",
    list: listName,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await syncBoard();
}
