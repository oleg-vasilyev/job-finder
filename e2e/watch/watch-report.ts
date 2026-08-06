import type { WatchSnapshot } from "./watch-snapshot.ts";

// The world's side of the watch. Nothing here may fail a scenario: an ordinary
// `npm run e2e` sets no port and every call is a no-op, and a page that has been
// closed must not turn into a rejected promise inside a verb.
//
// It is also deliberately not awaited by the caller — the post is a side effect
// of playing, never a step in it.

const WATCH_PORT = process.env["E2E_WATCH_PORT"];

const PACE_MS = Number(process.env["E2E_PACE_MS"] ?? "0");

const NO_PACE = 0;

export const watching = (): boolean => WATCH_PORT !== undefined;

export const reportTo = (snapshot: WatchSnapshot): void => {
  if (!watching()) {
    return;
  }

  void fetch(`http://127.0.0.1:${String(WATCH_PORT)}/state`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(snapshot),
  }).catch(() => undefined);
};

// A run nobody is looking at goes at full speed. A watched one pauses between
// verbs, because a scenario that plays in four seconds is not something a person
// can read.
export const pace = async (): Promise<void> => {
  if (PACE_MS <= NO_PACE) {
    return;
  }

  await new Promise<void>((done) => setTimeout(done, PACE_MS));
};
