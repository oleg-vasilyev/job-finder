import { createServer, type IncomingMessage, type Server } from "node:http";
import { watchPage } from "./watch-page.ts";
import { nothingYet, type WatchSnapshot } from "./watch-snapshot.ts";

// The watch server holds the last snapshot and nothing else. It is started by
// `watch-live.ts` *before* the run and outlives it, which is the whole point: the
// interesting moment is usually the last one, and a page served from inside the
// run goes blank exactly then.

const OK = 200;

const NO_CONTENT = 204;

const NOT_FOUND = 404;

const NOTHING = 0;

const NO_STORE = { "cache-control": "no-store" };

export interface WatchServer {
  readonly server: Server;
  finish(): void;
}

const readJson = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }

  const body = Buffer.concat(chunks);

  return body.length === NOTHING ? {} : JSON.parse(body.toString("utf8"));
};

export const startWatchServer = (port: number): Promise<WatchServer> => {
  let latest: WatchSnapshot = nothingYet;

  const server = createServer((request, response) => {
    void (async () => {
      const path = (request.url ?? "/").split("?")[0];

      if (request.method === "POST" && path === "/state") {
        latest = (await readJson(request)) as WatchSnapshot;
        response.writeHead(NO_CONTENT, NO_STORE);
        response.end();

        return;
      }

      if (path === "/state") {
        response.writeHead(OK, { "content-type": "application/json", ...NO_STORE });
        response.end(JSON.stringify(latest));

        return;
      }

      if (path === "/") {
        response.writeHead(OK, { "content-type": "text/html; charset=utf-8", ...NO_STORE });
        response.end(watchPage());

        return;
      }

      response.writeHead(NOT_FOUND, NO_STORE);
      response.end();
    })();
  });

  return new Promise((ready, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", () => {
      ready({
        server,
        finish: () => {
          latest = { ...latest, finished: true };
        },
      });
    });
  });
};
