// getUpdates long-polls: the bot asks, and the answer waits until there is
// something to say or the poll times out. Holding the request open is what keeps
// a scenario fast — otherwise every verb would wait for the next poll interval.

const NOTHING = 0;

const FIRST_UPDATE_ID = 1;

const POLL_TICK_MS = 10;

export interface UpdateQueue {
  push(update: Record<string, unknown>): void;
  take(longestWaitMs: number): Promise<Record<string, unknown>[]>;
  pending(): number;
}

export const createUpdateQueue = (): UpdateQueue => {
  let waiting: Record<string, unknown>[] = [];
  let nextId = FIRST_UPDATE_ID;

  const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

  return {
    push: (update) => {
      waiting = [...waiting, { update_id: nextId++, ...update }];
    },

    take: async (longestWaitMs) => {
      const until = Date.now() + longestWaitMs;

      while (waiting.length === NOTHING && Date.now() < until) {
        await sleep(POLL_TICK_MS);
      }

      const taken = waiting;
      waiting = [];

      return taken;
    },

    pending: () => waiting.length,
  };
};
