import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { loadEnv } from "#shared/config/env.ts";
import { homeDir } from "#shared/config/env.ts";
import { config } from "#shared/config/config-instance.ts";
import { applySchema } from "#shared/repository/schema.ts";


const dbFile = resolve(homeDir, loadEnv()["DB_PATH"] ?? config.dbPath);

mkdirSync(dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);

applySchema(db);
