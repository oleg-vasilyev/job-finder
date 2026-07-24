// Attaches an already-built package to its Trello card (no new LLM call) and
// runs the approval flow (form scan + Telegram card): node scripts/attach-package.ts <jobId>
import { jobs } from "../src/shared/repository/index.ts";
import { attachPackageToCard, presentForApproval } from "../src/features/application/package.ts";

const id = Number(process.argv[2]);
const job = jobs.byId(id);
if (!job) {throw new Error(`job #${id} not found`);}
if (!job.package_dir) {throw new Error(`job #${id} has no package — run: npm run stage:build-packages -- ${id}`);}

await attachPackageToCard(job);
await presentForApproval(job);
console.log(`#${id} ${job.title} — attached and presented`);
