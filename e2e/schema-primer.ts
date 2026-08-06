import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { DATABASE_IN_HOME } from "./scratch-home.ts";

// The database has to exist, with the app's own schema, *before* a scenario is
// seeded — otherwise the seed has nothing to insert into and the daily digest
// fires into a chat that never asked for it.
//
// This used to be done by starting the bot and stopping it again, which turned
// out to be the harness's one source of flake: on Windows the kill does not
// always land inside the grace period, and a surviving listener goes on taking
// updates meant for the next one. A short-lived process that loads the
// connection module applies exactly the same schema and ends by itself, so
// there is nothing to kill.

const projectRoot = resolve(import.meta.dirname, "..");

const LOAD_THE_CONNECTION = "await import('./src/shared/repository/connection.ts');";

export const primeSchema = (home: string): void => {
  execFileSync(process.execPath, ["--input-type=module", "-e", LOAD_THE_CONNECTION], {
    cwd: projectRoot,
    env: {
      ...process.env,
      JOB_FINDER_HOME: home,
      DB_PATH: DATABASE_IN_HOME,
      LOG_LEVEL: "error",
    },
    stdio: "pipe",
  });
};
