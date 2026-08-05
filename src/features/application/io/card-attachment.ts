import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { listIdByName, trello, trelloAttachFile } from "#shared/trello/trello-client.ts";
import { copy } from "#application/copy.en.ts";
import { packageComment } from "#application/render/package-comment.ts";
import { postCardComment } from "#application/io/card-comment.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


// Attaches an already-built package to the card: PDF, a comment with the cover
// letter and form answers, and a move into "Ready to approve". Re-attaching
// replaces both rather than adding a second copy.
export async function attachPackageToCard(job: JobRecord): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId || !job.package_dir) {
    return;
  }

  const dir = job.package_dir;
  const tailoring = JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")) as Tailoring;

  await replacePdf(cardId, dir);
  await replaceComment(cardId, packageComment(tailoring));
  await trello(`/cards/${cardId}`, "PUT", { idList: await listIdByName(COLUMNS.readyToApprove) });
}

async function replacePdf(cardId: string, dir: string): Promise<void> {
  const pdfName = readdirSync(dir).find((file) => file.endsWith(".pdf"));
  if (!pdfName) {
    throw new Error(`no PDF in ${dir}`);
  }

  const attachments = (await trello(`/cards/${cardId}/attachments`)) as Array<{
    id: string;
    name: string;
  }>;
  for (const attachment of attachments) {
    if (attachment.name.endsWith(".pdf")) {
      await trello(`/cards/${cardId}/attachments/${attachment.id}`, "DELETE");
    }
  }

  await trelloAttachFile(cardId, resolve(dir, pdfName), "application/pdf");
}

async function replaceComment(cardId: string, comment: string): Promise<void> {
  const actions = (await trello(`/cards/${cardId}/actions`)) as Array<{
    id: string;
    type: string;
    data: { text?: string };
  }>;
  for (const action of actions) {
    if (action.type === "commentCard" && action.data.text?.startsWith(copy.packageCommentPrefix)) {
      await trello(`/actions/${action.id}`, "DELETE");
    }
  }

  await postCardComment(cardId, comment);
}
