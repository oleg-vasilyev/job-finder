import { insertJob } from "../../shared/db.ts";
import { COLUMNS } from "../../shared/columns.ts";
import { trello, listIdByName } from "../../integrations/trello.ts";
import { sendTelegram } from "../../integrations/telegram.ts";
import { fetchJobByUrl } from "../ingest/fetch-job.ts";
import { scoreOne } from "../scoring/score.ts";
import { syncBoard } from "../board/board.ts";
import { presentForApproval } from "../application/package.ts";
import { jobs, type JobRow } from "./job-store.ts";


// Pause between the per-card messages in a /review batch.
const REVIEW_THROTTLE_MS = 200;

// How much of an error message to surface back to the chat.
const ERROR_TRUNC = 300;

// Move a job's Trello card into a column (no-op if it has no card yet).
export async function moveCard(job: JobRow, column: string): Promise<void> {
  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(column) });
  }
}

// Manually add a job by URL: fetch the description, score it, put it on the
// board, then run the approval flow. Score doesn't gate — a manual add is intent.
export async function addJobByUrl(url: string): Promise<void> {
  const existing = jobs.findByUrl(url);
  if (existing) {
    await sendTelegram(
      `Already in the pipeline: #${existing.id} ${existing.title} — ${existing.company} (status: ${existing.status})`
    );
    return;
  }

  await sendTelegram("Fetching the job description…");
  const job = await fetchJobByUrl(url);
  if (!job.title) {
    await sendTelegram("Couldn't parse the page — send a direct link to the job posting.");
    return;
  }

  if (!insertJob(job)) {
    await sendTelegram(`Looks like this job is already tracked: ${job.title} — ${job.company}`);
    return;
  }

  const jobId = jobs.latestIdByUrl(job.url);
  if (!jobId) {
    await sendTelegram("Inserted but not found in the DB — odd, check the logs.");
    return;
  }

  await sendTelegram(`Found: ${job.title} — ${job.company}${job.location ? ` (${job.location})` : ""}. Scoring…`);
  const verdict = await scoreOne(jobId);
  if (verdict) {
    const flags = verdict.red_flags?.length ? `\nRed flags: ${verdict.red_flags.join(", ")}` : "";
    await sendTelegram(`Score ${verdict.score}. ${verdict.summary ?? ""}${flags}\n\nBuilding the package…`);
  }

  jobs.setStatus(jobId, "scored");
  await syncBoard();
  await presentForApproval(jobs.byId(jobId)!);
}

// /review — send every card currently in the Review column, each with Approve/Decline.
export async function sendReviewCards(): Promise<void> {
  const listId = await listIdByName(COLUMNS.review);
  const cards = (await trello(`/lists/${listId}/cards?fields=id`)) as Array<{ id: string }>;
  if (cards.length === 0) {
    await sendTelegram(`"${COLUMNS.review}" is empty.`);
    return;
  }

  const reviewJobs = jobs.inCards(new Set(cards.map((card) => card.id)));
  await sendTelegram(`${reviewJobs.length} card(s) in "${COLUMNS.review}":`);
  for (const job of reviewJobs) {
    const meta = JSON.parse(String(job.score_json ?? "{}"));
    const text = `[${job.score}] ${job.title} — ${job.company}${job.location ? `\n📍 ${job.location}` : ""}\n${meta.summary ?? ""}`;
    await sendTelegram(text, {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "🔗 Job", url: job.url },
            { text: "✅ Approve", callback_data: `approve:${job.id}` },
            { text: "🚫 Decline", callback_data: `decline:${job.id}` },
          ],
        ],
      },
    });
    await new Promise((resolve) => setTimeout(resolve, REVIEW_THROTTLE_MS));
  }
}

// The user sent a cancellation reason — save it to the card and reject the job.
export async function cancelWithReason(jobId: number, reason: string): Promise<void> {
  const job = jobs.byId(jobId);
  if (!job) {
    await sendTelegram(`Job #${jobId} not found.`);
    return;
  }

  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}/actions/comments`, "POST", { text: `**Cancelled** — ${reason}` });
    await moveCard(job, COLUMNS.rejected);
  }

  jobs.setStatus(jobId, "skipped");
  await sendTelegram(`Cancelled ${job.title} — ${job.company}. Reason saved to the card.`);
}

// Watches "Ready to approve": a card dragged there by hand triggers the approval
// flow (build a package if there is none, scan the form, send the approval card).
export async function watchReadyToApprove(): Promise<void> {
  const listId = await listIdByName(COLUMNS.readyToApprove);
  const cards = (await trello(`/lists/${listId}/cards?fields=id`)) as Array<{ id: string }>;

  for (const card of cards) {
    const job = jobs.pendingApprovalByCard(card.id);
    if (!job) {
      continue;
    }

    try {
      await sendTelegram(`Dragged into "${COLUMNS.readyToApprove}": ${job.title} — ${job.company}. Preparing…`);
      await presentForApproval(job);
    } catch (e) {
      await sendTelegram(`Couldn't prepare #${job.id}: ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
    }
  }

  jobs.clearApprovalFlagExcept(cards.map((card) => card.id));
}
