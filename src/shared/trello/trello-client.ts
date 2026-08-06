import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { loadEnv, requireEnv } from "#shared/config/env.ts";
import { fetchWithRetry } from "#shared/http/fetch-retry.ts";
import { Method } from "#shared/http/http-states.ts";


const env = loadEnv();
const apiKey = requireEnv(env, "TRELLO_API_KEY");
const token = requireEnv(env, "TRELLO_TOKEN");

export const boardId = requireEnv(env, "TRELLO_BOARD_ID");
export const boardUrl = `https://trello.com/b/${boardId}`;

const authorized = (path: string): string => {
  const url = new URL(`https://api.trello.com/1${path}`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("token", token);

  return url.toString();
};

export async function trello(
  path: string,
  method: string = Method.Get,
  body?: unknown
): Promise<unknown> {
  const res = await fetchWithRetry(
    authorized(path),
    {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    },
    `Trello ${method} ${path}`
  );

  return res.json();
}

export async function trelloAttachFile(
  cardId: string,
  filePath: string,
  mimeType: string
): Promise<void> {
  const form = new FormData();
  form.append("file", new Blob([readFileSync(filePath)], { type: mimeType }), basename(filePath));

  await fetchWithRetry(
    authorized(`/cards/${cardId}/attachments`),
    { method: Method.Post, body: form },
    `Trello attach ${basename(filePath)}`
  );
}

export async function listIdByName(name: string): Promise<string> {
  const lists = (await trello(`/boards/${boardId}/lists`)) as Array<{ id: string; name: string }>;
  const found = lists.find((l) => l.name === name);
  if (!found) {
    throw new Error(`Trello list "${name}" not found`);
  }

  return found.id;
}
