import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { FakeTelegram } from "./fake-telegram/fake-telegram.ts";
import type { FakeTrello } from "./fake-trello/fake-trello.ts";

// One server per world, serving both outside worlds the bot talks to. Telegram
// answers under /bot<token>/<method> the way the real API does; Trello answers
// under /trello, which is what TRELLO_API_ROOT points at.

const OK = 200;

const NOT_FOUND = 404;

const NOTHING = 0;

const JSON_TYPE = "application/json";

const BOT_API_PATH = /^\/bot[^/]+\/([A-Za-z]+)$/;

const TRELLO_PREFIX = "/trello";

const readBody = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }

  const body = Buffer.concat(chunks);

  if (body.length === NOTHING) {
    return {};
  }

  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    return {};
  }
};

const send = (response: ServerResponse, status: number, value: unknown): void => {
  response.writeHead(status, { "content-type": JSON_TYPE, "cache-control": "no-store" });
  response.end(JSON.stringify(value));
};

export interface Fakes {
  readonly telegram: FakeTelegram;
  readonly trello: FakeTrello;
}

export const startFakeServer = (fakes: Fakes, port: number): Promise<Server> => {
  const server = createServer((request, response) => {
    void (async () => {
      const url = request.url ?? "";
      const method = request.method ?? "GET";
      const body = await readBody(request);

      const botMethod = BOT_API_PATH.exec(url.split("?")[0] ?? "")?.[1];
      if (botMethod !== undefined) {
        send(response, OK, await fakes.telegram.call(botMethod, body as Record<string, unknown>));

        return;
      }

      if (url.startsWith(TRELLO_PREFIX)) {
        const answered = fakes.trello.call(method, url.slice(TRELLO_PREFIX.length), body);

        send(response, answered.status, answered.answer);

        return;
      }

      send(response, NOT_FOUND, { message: `no route for ${method} ${url}` });
    })();
  });

  return new Promise((ready) => {
    server.listen(port, "127.0.0.1", () => {
      ready(server);
    });
  });
};
