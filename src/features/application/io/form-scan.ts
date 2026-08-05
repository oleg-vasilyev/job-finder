import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { config } from "#shared/config/config-instance.ts";
import { requireProfileText } from "#shared/config/profile-file.ts";
import { scannableFormUrl } from "#application/domain/scannable-form-url.ts";
import { buildFormAnswersPrompt } from "#application/render/form-answers-prompt.ts";
import { formScanComment, type FormScanOutcome } from "#application/render/form-scan-comment.ts";
import { extractFormFields } from "#application/io/form-fields-scan.ts";
import { postCardComment } from "#application/io/card-comment.ts";
import type { FormAnswer } from "#application/domain/form-fields.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


// A scan failure is reported inside the comment, not thrown: the reason belongs
// where the candidate will look for it, and it must not stop the approval card.
const ERROR_TRUNC = 120;

// Scans the application form (when it's a scrapeable ATS page), generates an
// answer for every field from the profile, and posts it as a card comment.
export async function scanAndCommentForm(job: JobRecord): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId) {
    return;
  }

  await postCardComment(cardId, formScanComment(await scanForm(job)));
}

async function scanForm(job: JobRecord): Promise<FormScanOutcome> {
  const formUrl = scannableFormUrl(job.url);
  if (!formUrl) {
    return { kind: "not-scannable", url: job.url };
  }

  try {
    const fields = await extractFormFields(formUrl);
    if (fields.length === 0) {
      return { kind: "no-fields", formUrl };
    }

    const answers = parseJsonReply(
      askClaude(buildFormAnswersPrompt(requireProfileText(), job, fields), config.llm.packageModel)
    ) as FormAnswer[];

    return { kind: "answered", fieldCount: fields.length, answers };
  } catch (e) {
    return { kind: "failed", formUrl, reason: (e as Error).message.slice(0, ERROR_TRUNC) };
  }
}
