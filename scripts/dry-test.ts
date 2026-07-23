import { db } from "../src/db.ts";
import { submitApplication } from "../src/submit.ts";

const id = Number(process.argv[2]);
const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown>;
const res = await submitApplication(job, { dryRun: true });
console.log(JSON.stringify(res, null, 2));
