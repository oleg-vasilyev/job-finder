import { boardId, trello } from "#shared/trello/trello-client.ts";
import type { BoardList } from "#board/domain/list-lookup.ts";


// Read once per sync rather than per card: a pass that boards twenty jobs would
// otherwise ask Trello where its own columns are twenty times.
export async function readBoardLists(): Promise<BoardList[]> {
  return (await trello(`/boards/${boardId}/lists`, "GET")) as BoardList[];
}
