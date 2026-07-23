// Прикрепляет уже собранный пакет к карточке Trello (без нового вызова LLM)
// и присылает пинг с кнопками: node scripts/attach-package.ts <jobId>
import { db } from "../src/db.ts";
import { attachPackageToCard, notifyPackageReady } from "../src/package.ts";

const id = Number(process.argv[2]);
const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
if (!job) throw new Error(`job #${id} not found`);
if (!job.package_dir) throw new Error(`job #${id} has no package — run: npm run package -- ${id}`);

await attachPackageToCard(job);
await notifyPackageReady(job);
console.log(`#${id} ${job.title} — attached and notified`);
