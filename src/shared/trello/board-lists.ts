import { asRecord, asWritten } from "#shared/parsing/parsed-values.ts";
import { boardId, trello } from "#shared/trello/trello-client.ts";
import { Method } from "#shared/http/http-states.ts";


export interface TrelloList {
  id: string;
  name: string;
}

const toLists = (answer: unknown): TrelloList[] =>
  (Array.isArray(answer) ? answer : [])
    .map(asRecord)
    .map((list) => ({ id: asWritten(list["id"]), name: asWritten(list["name"]) }));

export async function readBoardLists(): Promise<TrelloList[]> {
  return toLists(await trello(`/boards/${boardId}/lists`, Method.Get));
}

export function requireListId(lists: TrelloList[], name: string): string {
  const found = lists.find((list) => list.name === name);
  if (!found) {
    throw new Error(`Trello list "${name}" not found on board`);
  }

  return found.id;
}

export async function listIdByName(name: string): Promise<string> {
  return requireListId(await readBoardLists(), name);
}
