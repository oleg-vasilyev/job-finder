import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { uploadedFileIn } from "./fake-trello/uploaded-file.ts";
import type { FakeBoards } from "./fake-boards/fake-boards.ts";
import type { FakeTelegram } from "./fake-telegram/fake-telegram.ts";
import type { FakeTrello } from "./fake-trello/fake-trello.ts";

// One server per world, serving every outside world the bot talks to over HTTP.
// Telegram answers under /bot<token>/<method> the way the real API does; Trello
// answers under /trello and the job boards under /boards, which is what
// TRELLO_API_ROOT and JOB_BOARDS_API_ROOT point at.

const OK = 200;

const NOT_FOUND = 404;

const NOTHING = 0;

const JSON_TYPE = "application/json";

const BOT_API_PATH = /^\/bot[^/]+\/([A-Za-z]+)$/;

const TRELLO_PREFIX = "/trello";

const MULTIPART = "multipart/form-data";

// A file upload is the one body that is not JSON. It is read back into what a
// board would know about it — a name, a type and a size — so the multipart the
// bot builds has to be well formed for the attachment to arrive at all.
const readBody = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }

  const body = Buffer.concat(chunks);

  if (body.length === NOTHING) {
    return {};
  }

  const contentType = request.headers["content-type"] ?? "";

  if (contentType.startsWith(MULTIPART)) {
    return uploadedFileIn(body, contentType) ?? {};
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
  readonly boards: FakeBoards;
}

const BOARDS_PREFIX = "/boards";

const HTML_TYPE = "text/html; charset=utf-8";

const sendText = (response: ServerResponse, body: string): void => {
  response.writeHead(OK, { "content-type": HTML_TYPE, "cache-control": "no-store" });
  response.end(body);
};

const POLLING = "getUpdates";

// Every request except the long poll is the bot doing something, and that is what
// a verb waits to stop. Noticing it here rather than inside the Telegram fake is
// what lets a scenario survive the packaging path: building a package is a long
// stretch of Trello calls and two blocking subprocesses, with not one message
// sent — silence that would otherwise read as "the bot has finished".
export const startFakeServer = (
  fakes: Fakes,
  port: number,
  onWork: () => void
): Promise<Server> => {
  const server = createServer((request, response) => {
    void (async () => {
      const url = request.url ?? "";
      const method = request.method ?? "GET";
      const body = await readBody(request);

      const botMethod = BOT_API_PATH.exec(url.split("?")[0] ?? "")?.[1];
      if (botMethod !== undefined) {
        if (botMethod !== POLLING) {
          onWork();
        }

        send(response, OK, await fakes.telegram.call(botMethod, body as Record<string, unknown>));

        return;
      }

      onWork();

      if (url.startsWith(TRELLO_PREFIX)) {
        const answered = fakes.trello.call(method, url.slice(TRELLO_PREFIX.length), body);

        send(response, answered.status, answered.answer);

        return;
      }

      if (url.startsWith(BOARDS_PREFIX)) {
        const answered = fakes.boards.call(url.slice(BOARDS_PREFIX.length));

        switch (answered.kind) {
          case "json":
            send(response, OK, answered.value);

            return;

          case "html":
            sendText(response, answered.value);

            return;

          case "missing":
            break;
        }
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
