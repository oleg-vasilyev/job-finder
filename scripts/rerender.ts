// Re-renders a package PDF from the saved tailoring.json (no new LLM call),
// replaces the Trello card attachments, and removes duplicate bot comments.
// Run: node scripts/rerender.ts <jobId>

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { jobs } from "#shared/repository/repository-instance.ts";
import { requireProfileData } from "#shared/config/profile-file.ts";
import { toCvProfile } from "#application/domain/cv-profile.ts";
import { renderCvHtml } from "#application/render/cv-html.ts";
import { copy } from "#application/copy.en.ts";
import { htmlToPdf } from "#shared/chrome-pdf/chrome-pdf.ts";
import { trello, trelloAttachFile } from "#shared/trello/trello-client.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


const id = Number(process.argv[2]);
const job = jobs.byId(id);
if (!job?.package_dir) {throw new Error(`job #${id} has no package`);}
const dir = String(job.package_dir);

const t = JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")) as Tailoring;
const htmlPath = resolve(dir, "cv.html");
writeFileSync(htmlPath, renderCvHtml(toCvProfile(requireProfileData()), t), "utf8");
const pdfName = readdirSync(dir).find((f) => f.endsWith(".pdf"));
if (!pdfName) {throw new Error("no existing pdf in package dir");}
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
    (c) => c.type === "commentCard" && c.data.text?.startsWith(copy.packageCommentPrefix)
  );
  for (const c of botComments.slice(1)) {
    await trello(`/actions/${c.id}`, "DELETE");
  }
  if (botComments.length > 1) {console.log(`trello: removed ${botComments.length - 1} duplicate comments`);}
}
