export interface TrelloCredentials {
  key: string;
  token: string;
}

export interface BoardSummary {
  name: string;
  shortUrl: string;
}

// Same reason as the Telegram calls: the shared Trello client reads its
// credentials at import time, and here they are being collected.
async function trelloApi(
  credentials: TrelloCredentials,
  path: string,
  method = "GET",
  params: Record<string, string> = {}
): Promise<unknown> {
  const url = new URL(`https://api.trello.com/1${path}`);
  url.searchParams.set("key", credentials.key);
  url.searchParams.set("token", credentials.token);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  const response = await fetch(url, { method });
  if (!response.ok) {
    throw new Error(`Trello ${method} ${path}: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

export async function credentialsWork(credentials: TrelloCredentials): Promise<boolean> {
  try {
    await trelloApi(credentials, "/members/me", "GET", { fields: "username" });

    return true;
  } catch {
    return false;
  }
}

// Created with no lists of its own: the columns below are the ones the bot
// files cards into, and Trello's defaults would sit alongside them.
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

// Adds only what is missing, so a board someone has already arranged keeps its
// order and a re-run adds nothing.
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
