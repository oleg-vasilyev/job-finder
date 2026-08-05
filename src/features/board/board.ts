import { pathToFileURL } from "node:url";
import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { columnForScore } from "#board/domain/board-column.ts";
import { requireListId, type BoardList } from "#board/domain/list-lookup.ts";
import { toScoreAnalysis } from "#board/domain/score-analysis.ts";
import { readBoardLists } from "#board/io/board-lists.ts";
import { boardCard } from "#board/render/board-card.ts";
import type { BoardedJob } from "#shared/jobs/job-types.ts";
import type { BoardCandidate } from "#shared/repository/repository-contract.ts";


const log = createLogger("board");

// Pause between Trello card creations so we stay under the API rate limit.
const CARD_THROTTLE_MS = 300;

export async function syncBoard(): Promise<BoardedJob[]> {
  const lists = await readBoardLists();
  const added: BoardedJob[] = [];

  for (const row of jobs.readyForBoard()) {
    added.push(await publish(row, lists));
    await sleep(CARD_THROTTLE_MS);
  }

  log.info(`${added.length} cards created`);

  return added;
}

async function publish(row: BoardCandidate, lists: BoardList[]): Promise<BoardedJob> {
  const score = Number(row.score);
  const analysis = toScoreAnalysis(row.score_json);
  const listName = columnForScore(score, config.thresholds.prepare);
  const card = boardCard(row, score, analysis);

  const created = (await trello("/cards", "POST", {
    idList: requireListId(lists, listName),
    name: card.title,
    desc: card.description,
    pos: "bottom",
  })) as { id: string };
  jobs.attachCard(row.id, created.id);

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
