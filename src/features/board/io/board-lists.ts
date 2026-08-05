import { boardId, trello } from "#shared/trello/trello-client.ts";
import type { BoardList } from "#board/domain/list-lookup.ts";


export async function readBoardLists(): Promise<BoardList[]> {
  return (await trello(`/boards/${boardId}/lists`, "GET")) as BoardList[];
}
