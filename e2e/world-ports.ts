// A world is a port, a bot process and a database file. The Vitest worker id
// names all three, so scenario files running side by side never collide.

const FIRST_PORT = 8140;

const FIRST_WORKER = 1;

const workerNumber = (worker: string | undefined): number =>
  Number(worker ?? String(FIRST_WORKER)) || FIRST_WORKER;

export const portForWorker = (worker: string | undefined): number =>
  FIRST_PORT + workerNumber(worker);

export const databaseForWorker = (worker: string | undefined): string =>
  `data/job-finder.e2e-${String(workerNumber(worker))}.db`;
