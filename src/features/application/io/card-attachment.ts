import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { trello, trelloAttachFile } from "#shared/trello/trello-client.ts";
import { listIdByName } from "#shared/trello/board-lists.ts";
import { attachmentsOf } from "#shared/trello/trello-answers.ts";
import { copy } from "#application/copy.en.ts";
import { toTailoring } from "#application/domain/tailoring.ts";
import { packageComment } from "#application/render/package-comment.ts";
import { deleteCardComments, postCardComment } from "#application/io/card-comment.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


export async function attachPackageToCard(job: JobRecord): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId || !job.package_dir) {
    return;
  }

  const dir = job.package_dir;
  const tailoring = toTailoring(JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")));

  await replacePdf(cardId, dir);
  await replaceComment(cardId, packageComment(tailoring));
  await trello(`/cards/${cardId}`, "PUT", { idList: await listIdByName(COLUMNS.readyToApprove) });
}

async function replacePdf(cardId: string, dir: string): Promise<void> {
  const pdfName = readdirSync(dir).find((file) => file.endsWith(".pdf"));
  if (!pdfName) {
    throw new Error(`no PDF in ${dir}`);
  }

  const attachments = attachmentsOf(await trello(`/cards/${cardId}/attachments`));
  for (const attachment of attachments) {
    if (attachment.name.endsWith(".pdf")) {
      await trello(`/cards/${cardId}/attachments/${attachment.id}`, "DELETE");
    }
  }

  await trelloAttachFile(cardId, resolve(dir, pdfName), "application/pdf");
}

async function replaceComment(cardId: string, comment: string): Promise<void> {
  await deleteCardComments(cardId, copy.packageCommentPrefix);
  await postCardComment(cardId, comment);
}
