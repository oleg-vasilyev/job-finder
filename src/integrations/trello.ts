import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { loadEnv, requireEnv } from "#shared/config/env.ts";


const env = loadEnv();
const apiKey = requireEnv(env, "TRELLO_API_KEY");
const token = requireEnv(env, "TRELLO_TOKEN");

export const boardId = requireEnv(env, "TRELLO_BOARD_ID");
export const boardUrl = `https://trello.com/b/${boardId}`;

export async function trello(path: string, method = "GET", body?: unknown): Promise<unknown> {
  const url = new URL(`https://api.trello.com/1${path}`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("token", token);
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Trello ${method} ${path}: ${res.status} ${await res.text()}`);
  }

  return res.json();
}

export async function trelloAttachFile(cardId: string, filePath: string, mimeType: string): Promise<void> {
  const url = new URL(`https://api.trello.com/1/cards/${cardId}/attachments`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("token", token);
  const form = new FormData();
  form.append("file", new Blob([readFileSync(filePath)], { type: mimeType }), basename(filePath));
  const res = await fetch(url, { method: "POST", body: form });
  if (!res.ok) {
    throw new Error(`Trello attach: ${res.status} ${await res.text()}`);
  }
}

export async function listIdByName(name: string): Promise<string> {
  const lists = (await trello(`/boards/${boardId}/lists`)) as Array<{ id: string; name: string }>;
  const found = lists.find((l) => l.name === name);
  if (!found) {
    throw new Error(`Trello list "${name}" not found`);
  }

  return found.id;
}
