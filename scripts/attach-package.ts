import { jobs } from "#shared/repository/repository-instance.ts";
import { attachPackageToCard } from "#application/io/card-attachment.ts";
import { presentForApproval } from "#application/package.ts";


const id = Number(process.argv[2]);
const job = jobs.byId(id);
if (!job) {throw new Error(`job #${id} not found`);}
if (!job.package_dir) {throw new Error(`job #${id} has no package — run: npm run tools -- package ${id}`);}

await attachPackageToCard(job);
await presentForApproval(job);
console.log(`#${id} ${job.title} — attached and presented`);
