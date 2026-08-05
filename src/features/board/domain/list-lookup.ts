export interface BoardList {
  id: string;
  name: string;
}

// A column named in the code but absent from the board means setup never ran,
// or someone renamed a list by hand. Creating the card anyway would file it
// where nothing looks for it, so this refuses instead.
export function requireListId(lists: BoardList[], name: string): string {
  const found = lists.find((list) => list.name === name);
  if (!found) {
    throw new Error(`Trello list "${name}" not found on board`);
  }

  return found.id;
}
