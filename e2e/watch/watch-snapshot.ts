import type { BoardColumn } from "../fake-trello/fake-trello.ts";
import type { ChatMessage } from "../fake-telegram/chat-log.ts";
import type { PublishedCommand } from "../fake-telegram/fake-telegram.ts";

// What the watch page is shown. It is a snapshot, not a stream: the world posts
// the whole of it after every verb, and the page draws whatever arrived last. A
// stream would need the page to be right about what it already had, and a page
// that misses one message is then wrong until it reloads.

export type Verdict = "running" | "passed" | "failed";

export interface WatchSnapshot {
  readonly scenario: string;
  readonly step: string;
  readonly verdict: Verdict;
  readonly detail: string | null;
  readonly messages: readonly ChatMessage[];
  readonly answers: readonly string[];
  readonly commands: readonly PublishedCommand[];
  readonly board: readonly BoardColumn[];
  readonly finished: boolean;
}

export const nothingYet: WatchSnapshot = {
  scenario: "waiting for the first scenario",
  step: "",
  verdict: "running",
  detail: null,
  messages: [],
  answers: [],
  commands: [],
  board: [],
  finished: false,
};
