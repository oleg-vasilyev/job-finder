// Перегенерирует PDF пакета из сохранённого tailoring.json (без нового вызова LLM),
// заменяет вложения на карточке Trello и убирает дубли бот-комментариев.
// Запуск: node scripts/rerender.ts <jobId>

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { db } from "../src/db.ts";
import { renderCvHtml, loadProfile, type Tailoring } from "../src/lib/cvhtml.ts";
import { htmlToPdf } from "../src/lib/pdf.ts";
import { trello, trelloAttachFile } from "../src/lib/trello.ts";

const id = Number(process.argv[2]);
const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
if (!job?.package_dir) throw new Error(`job #${id} has no package`);
const dir = String(job.package_dir);

const t = JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")) as Tailoring;
const htmlPath = resolve(dir, "cv.html");
writeFileSync(htmlPath, renderCvHtml(loadProfile(), t), "utf8");
const pdfName = readdirSync(dir).find((f) => f.endsWith(".pdf"));
if (!pdfName) throw new Error("no existing pdf in package dir");
const pdfPath = resolve(dir, pdfName);
htmlToPdf(htmlPath, pdfPath);
console.log(`rerendered: ${pdfPath}`);

const cardId = String(job.trello_card_id ?? "");
if (cardId) {
  const attachments = (await trello(`/cards/${cardId}/attachments`)) as Array<{ id: string; name: string }>;
  for (const a of attachments) {
    if (a.name.endsWith(".pdf")) {
      await trello(`/cards/${cardId}/attachments/${a.id}`, "DELETE");
    }
  }
  await trelloAttachFile(cardId, pdfPath, "application/pdf");
  console.log("trello: attachments replaced");

  const comments = (await trello(`/cards/${cardId}/actions`)) as Array<{
    id: string;
    type: string;
    data: { text?: string };
  }>;
  const botComments = comments.filter(
    (c) => c.type === "commentCard" && c.data.text?.startsWith("**Пакет заявки готов**")
  );
  for (const c of botComments.slice(1)) {
    await trello(`/actions/${c.id}`, "DELETE");
  }
  if (botComments.length > 1) console.log(`trello: removed ${botComments.length - 1} duplicate comments`);
}
