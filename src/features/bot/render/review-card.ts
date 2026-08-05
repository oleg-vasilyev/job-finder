import { encodeCallbackData } from "#shared/telegram/callback-data.ts";
import { copy } from "#bot/copy.en.ts";
import type { ScoreAnalysis } from "#board/domain/score-analysis.ts";
import type { InlineKeyboard } from "#shared/telegram/inline-keyboard.ts";
import type { ReviewCard } from "#shared/repository/repository-contract.ts";


export interface ReviewMessage {
  text: string;
  keyboard: InlineKeyboard;
}

// One card in a /review batch: enough to decide from the message itself, and
// the two answers that decision can take.
export function reviewMessage(job: ReviewCard, analysis: ScoreAnalysis): ReviewMessage {
  return {
    text: copy.reviewCard(
      String(job.score),
      job.title,
      job.company,
      job.location ? copy.reviewPlace(job.location) : copy.noPlace,
      analysis.summary ?? copy.noSummary
    ),
    keyboard: [
      [
        { text: copy.buttonJob, url: job.url },
        { text: copy.buttonApprove, callback_data: encodeCallbackData("approve", job.id) },
        { text: copy.buttonDecline, callback_data: encodeCallbackData("decline", job.id) },
      ],
    ],
  };
}
