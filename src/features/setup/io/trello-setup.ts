import { Reach } from "#setup/domain/setup-states.ts";


export interface TrelloCredentials {
  key: string;
  token: string;
}

export interface BoardSummary {
  name: string;
  shortUrl: string;
}

function authorized(
  credentials: TrelloCredentials,
  path: string,
  params: Record<string, string>
): URL {
  const url = new URL(`https://api.trello.com/1${path}`);
  url.searchParams.set("key", credentials.key);
  url.searchParams.set("token", credentials.token);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  return url;
}

async function trelloApi(
  credentials: TrelloCredentials,
  path: string,
  method = "GET",
  params: Record<string, string> = {}
): Promise<unknown> {
  const response = await fetch(authorized(credentials, path, params), { method });
  if (!response.ok) {
    throw new Error(`Trello ${method} ${path}: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

export async function checkCredentials(credentials: TrelloCredentials): Promise<Reach> {
  let response: Response;
  try {
    response = await fetch(authorized(credentials, "/members/me", { fields: "username" }));
  } catch {
    return Reach.Unreachable;
  }

  return response.ok ? Reach.Accepted : Reach.Rejected;
}

export async function createBoard(
  credentials: TrelloCredentials,
  name: string
): Promise<string> {
  const board = (await trelloApi(credentials, "/boards", "POST", {
    name,
    defaultLists: "false",
  })) as { id: string };

  return board.id;
}

export async function readBoard(
  credentials: TrelloCredentials,
  boardId: string
): Promise<BoardSummary> {
  return (await trelloApi(credentials, `/boards/${boardId}`, "GET", {
    fields: "name,shortUrl",
  })) as BoardSummary;
}

export async function addMissingColumns(
  credentials: TrelloCredentials,
  boardId: string,
  columns: string[]
): Promise<void> {
  const lists = (await trelloApi(credentials, `/boards/${boardId}/lists`, "GET", {
    filter: "open",
    fields: "name",
  })) as Array<{ name: string }>;
  const existing = lists.map((list) => list.name);

  for (const name of columns) {
    if (!existing.includes(name)) {
      await trelloApi(credentials, "/lists", "POST", { name, idBoard: boardId, pos: "bottom" });
    }
  }
}
