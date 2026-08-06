import { JobStatus } from "#shared/jobs/job-states.ts";
import { ERROR_CHARS_IN_CHAT } from "#bot/domain/chat-error-cap.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { trello } from "#shared/trello/trello-client.ts";
import { listIdByName } from "#shared/trello/board-lists.ts";
import { cardIdsOf } from "#shared/trello/trello-answers.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { presentForApproval } from "#application/package.ts";
import { syncBoard } from "#board/board.ts";
import { toScoreAnalysis } from "#board/domain/score-analysis.ts";
import { fetchJobByUrl } from "#ingest/fetch-job.ts";
import { scoreOne } from "#scoring/score.ts";
import { copy } from "#bot/copy.en.ts";
import { moveCard } from "#bot/io/chat/card-moves.ts";
import { reviewMessage } from "#bot/render/review-card.ts";
import type { ScoreResult } from "#scoring/domain/score-result.ts";


const REVIEW_THROTTLE_MS = 200;

const NOTHING = 0;

export async function addJobByUrl(url: string): Promise<void> {
  const existing = jobs.findByUrl(url);
  if (existing) {
    await sendTelegram(
      copy.alreadyTracked(
        String(existing.id),
        existing.title,
        existing.company,
        existing.status
      )
    );

    return;
  }

  await sendTelegram(copy.fetching);
  const job = await fetchJobByUrl(url);
  if (!job.title) {
    await sendTelegram(copy.unparseable);

    return;
  }

  if (!jobs.insert(job)) {
    await sendTelegram(copy.duplicate(job.title, job.company));

    return;
  }

  const jobId = jobs.latestIdByUrl(job.url);
  if (!jobId) {
    await sendTelegram(copy.insertedButMissing);

    return;
  }

  await sendTelegram(
    copy.found(job.title, job.company, job.location ? copy.place(job.location) : copy.noPlace)
  );
  await reportVerdict(await scoreOne(jobId));

  jobs.setStatus(jobId, JobStatus.Scored);
  await syncBoard();
  await presentForApproval(jobs.byId(jobId)!);
}

export async function sendReviewCards(): Promise<void> {
  const cardIds = await cardIdsIn(COLUMNS.review);
  if (cardIds.length === NOTHING) {
    await sendTelegram(copy.reviewEmpty(COLUMNS.review));

    return;
  }

  const reviewJobs = jobs.byCardIds(new Set(cardIds));
  await sendTelegram(copy.reviewCount(String(reviewJobs.length), COLUMNS.review));

  for (const job of reviewJobs) {
    const { text, keyboard } = reviewMessage(job, toScoreAnalysis(job.score_json));
    await sendTelegram(text, { reply_markup: { inline_keyboard: keyboard } });
    await sleep(REVIEW_THROTTLE_MS);
  }
}

export async function cancelWithReason(jobId: number, reason: string): Promise<void> {
  const job = jobs.byId(jobId);
  if (!job) {
    await sendTelegram(copy.missingJob(String(jobId)));

    return;
  }

  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}/actions/comments`, "POST", {
      text: copy.cancelComment(reason),
    });
    await moveCard(job, COLUMNS.rejected);
  }

  jobs.setStatus(jobId, JobStatus.Skipped);
  await sendTelegram(copy.cancelled(job.title, job.company));
}

export async function watchReadyToApprove(): Promise<void> {
  const cardIds = await cardIdsIn(COLUMNS.readyToApprove);

  for (const cardId of cardIds) {
    const job = jobs.awaitingApprovalByCard(cardId);
    if (!job) {
      continue;
    }

    jobs.markApprovalNotified(job.id);

    try {
      await sendTelegram(copy.dragged(COLUMNS.readyToApprove, job.title, job.company));
      await presentForApproval(job);
    } catch (e) {
      await sendTelegram(
        copy.couldNotPrepare(
          String(job.id),
          (e as Error).message.slice(NOTHING, ERROR_CHARS_IN_CHAT),
          COLUMNS.readyToApprove
        )
      );
    }
  }

  jobs.clearApprovalFlagExcept(cardIds);
}

async function cardIdsIn(column: string): Promise<string[]> {
  const listId = await listIdByName(column);
  return cardIdsOf(await trello(`/lists/${listId}/cards?fields=id`));
}

async function reportVerdict(verdict: ScoreResult | null): Promise<void> {
  if (!verdict) {
    return;
  }

  const flags = verdict.red_flags?.length
    ? copy.redFlags(verdict.red_flags.join(copy.listSeparator))
    : copy.noRedFlags;

  await sendTelegram(
    copy.scored(String(verdict.score), verdict.summary ?? copy.noSummary, flags)
  );
}
