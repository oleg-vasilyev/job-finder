import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { loadEnv } from "#shared/config/env.ts";
import { rootDir } from "#shared/config/env.ts";
import { config } from "#shared/config/config-instance.ts";
import { applySchema } from "#shared/repository/schema.ts";


// Connection only. Queries live in sqlite-repository.ts and the tables live in
// schema.ts — nothing outside this folder should import `db`.
//
// DB_PATH points a run at another file. Nothing in the product needs that; the
// integration spec does, and a spec that raises its own tables is a spec of a
// second schema.
const dbFile = resolve(rootDir, loadEnv()["DB_PATH"] ?? config.dbPath);

mkdirSync(dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);

applySchema(db);
