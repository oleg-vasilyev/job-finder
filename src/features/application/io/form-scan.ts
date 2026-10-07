import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { config } from "#shared/config/config-instance.ts";
import { requireProfileText } from "#shared/config/profile-file.ts";
import { copy } from "#application/copy.en.ts";
import { FormScan } from "#application/domain/application-states.ts";
import { toFormAnswers } from "#application/domain/form-answers.ts";
import { scannableFormUrl } from "#application/domain/scannable-form-url.ts";
import { buildFormAnswersPrompt } from "#application/render/form-answers-prompt.ts";
import { formScanComment, type FormScanOutcome } from "#application/render/form-scan-comment.ts";
import { extractFormFields } from "#application/io/form-fields-scan.ts";
import { cardCarriesComment, postCardComment } from "#application/io/card-comment.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const ERROR_TRUNC = 120;

export async function scanAndCommentForm(job: JobRecord): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId) {
    return;
  }

  if (await cardCarriesComment(cardId, copy.formCommentPrefix)) {
    return;
  }

  await postCardComment(cardId, formScanComment(await scanForm(job)));
}

async function scanForm(job: JobRecord): Promise<FormScanOutcome> {
  const formUrl = scannableFormUrl(job.url);
  if (!formUrl) {
    return { kind: FormScan.NotScannable, url: job.url };
  }

  try {
    const fields = await extractFormFields(formUrl);
    if (fields.length === 0) {
      return { kind: FormScan.NoFields, formUrl };
    }

    const answers = toFormAnswers(
      parseJsonReply(
        askClaude(buildFormAnswersPrompt(requireProfileText(), job, fields), config.llm.packageModel, config.llm.packageEffort)
      )
    );
    if (answers.length === 0) {
      throw new Error(`no usable answers came back for ${String(fields.length)} fields`);
    }

    return { kind: FormScan.Answered, fieldCount: fields.length, answers };
  } catch (e) {
    return { kind: FormScan.Failed, formUrl, reason: (e as Error).message.slice(0, ERROR_TRUNC) };
  }
}
