export interface BoardList {
  id: string;
  name: string;
}


export function requireListId(lists: BoardList[], name: string): string {
  const found = lists.find((list) => list.name === name);
  if (!found) {
    throw new Error(`Trello list "${name}" not found on board`);
  }

  return found.id;
}
