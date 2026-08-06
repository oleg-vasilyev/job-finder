// A world is a port, a bot process and a home folder. The Vitest worker id names
// all three, so scenario files running side by side never collide.
//
// The home is what JOB_FINDER_HOME points the bot at: its config, its profile,
// its database and the packages it writes all land inside it. One folder to wipe
// between runs, and nothing of the scenario's leaks into the checkout.

const FIRST_PORT = 8140;

const FIRST_WORKER = 1;

const workerNumber = (worker: string | undefined): number =>
  Number(worker ?? String(FIRST_WORKER)) || FIRST_WORKER;

export const portForWorker = (worker: string | undefined): number =>
  FIRST_PORT + workerNumber(worker);

export const homeForWorker = (worker: string | undefined): string =>
  `data/e2e-home-${String(workerNumber(worker))}`;
