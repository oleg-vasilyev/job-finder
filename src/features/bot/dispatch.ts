import { createLogger } from "#shared/logging/logger.ts";
import {
  getUpdates,
  answerCallback,
  sendTelegram,
  CHAT_ID,
  type Update,
  type CallbackQuery,
} from "#shared/telegram/telegram-client.ts";
import { checkMail } from "#mail/mailmon.ts";
import { callbackActions } from "#bot/callbacks.ts";
import { addJobByUrl, sendReviewCards, cancelWithReason, watchReadyToApprove } from "#bot/flows.ts";
import { HELP_TEXT } from "#bot/commands.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { pendingCancel } from "#bot/pending-cancel.ts";
import { startPipelineRun } from "#bot/pipeline-run.ts";
import { noteFailure, noteSuccess } from "#bot/alerts.ts";
import { sendDailyReportIfDue } from "#digest/daily.ts";


const log = createLogger("listener");

// How much of an error message to surface back to the chat.
const ERROR_TRUNC = 300;

// Backoff after a failed long-poll, and how often the background checks run.
const POLL_RETRY_MS = 10000;
const BOARD_INTERVAL_MS = 60 * 1000;
const MAIL_INTERVAL_MS = 20 * 60 * 1000;
const PIPELINE_INTERVAL_MS = 2 * 60 * 60 * 1000;

// Don't search the moment the bot starts: a crash-restart loop would otherwise
// launch a run every time. Wait a couple of minutes instead.
const PIPELINE_FIRST_RUN_DELAY_MS = 2 * 60 * 1000;

// A text message is matched against these routes in order; first match wins.
const textRoutes: Array<{ match(text: string): boolean; run(text: string): Promise<void> }> = [
  {
    match: (text) => /^\/?add\s+https?:\/\/\S+/i.test(text) || /^https?:\/\/\S+$/i.test(text),
    run: (text) => addJobByUrl(text.match(/https?:\/\/\S+/)![0]),
  },
  {
    match: (text) => text === "/review" || text === "review",
    run: () => sendReviewCards(),
  },
  {
    match: (text) => text === "/help" || text === "help" || text === "/start",
    run: () => sendTelegram(HELP_TEXT),
  },
];

async function handleText(rawText: string): Promise<void> {
  const text = rawText.trim();

  // A pending cancellation is waiting for its reason.
  if (pendingCancel.isArmed && !text.startsWith("/")) {
    await cancelWithReason(pendingCancel.take()!, text);
    return;
  }

  const route = textRoutes.find((candidate) => candidate.match(text));
  if (!route) {
    return;
  }

  try {
    await route.run(text);
  } catch (e) {
    await sendTelegram(`Failed: ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
  }
}

async function handleCallback(callback: CallbackQuery): Promise<void> {
  const [actionName, jobIdPart] = (callback.data ?? "").split(":");
  const action = actionName ? callbackActions[actionName] : undefined;
  const job = jobs.byId(Number(jobIdPart));
  if (!action || !job) {
    await answerCallback(callback.id, "Job not found");
    return;
  }

  await answerCallback(callback.id, action.ack);
  try {
    await action.run({ job, label: `${job.title} — ${job.company}`, message: callback.message });
  } catch (e) {
    await sendTelegram(`Error: ${(e as Error).message.slice(0, ERROR_TRUNC)}`);
  }
}

async function handleUpdate(update: Update): Promise<void> {
  if (update.callback_query) {
    await handleCallback(update.callback_query);
    return;
  }

  if (update.message?.text && String(update.message.chat.id) === CHAT_ID) {
    await handleText(update.message.text);
  }
}

let offset = 0;

// Long-poll once and dispatch every update; swallow poll errors with a backoff.
export async function pollAndDispatch(): Promise<void> {
  try {
    const { result } = await getUpdates(offset);
    for (const update of result ?? []) {
      offset = update.update_id + 1;
      await handleUpdate(update);
    }
    noteSuccess("telegram");
  } catch (e) {
    log.error(`poll error — ${(e as Error).message}`);

    // A failing poll means the chat is unreachable, so an alert about it can't
    // arrive either. Still recorded, so the message goes out once we're back.
    await noteFailure("telegram", e as Error);
    await new Promise((resolve) => setTimeout(resolve, POLL_RETRY_MS));
  }
}

let lastBoardCheck = 0;
let lastMailCheck = 0;
let lastPipelineRun = Date.now() - PIPELINE_INTERVAL_MS + PIPELINE_FIRST_RUN_DELAY_MS;

async function runCheck(name: string, check: () => Promise<void>): Promise<void> {
  try {
    await check();
    noteSuccess(name);
  } catch (e) {
    log.error(`${name} failed — ${(e as Error).message}`);
    await noteFailure(name, e as Error);
  }
}

// Run the board, mail and job-search checks whenever their intervals come due.
export async function runDueChecks(): Promise<void> {
  const now = Date.now();
  if (now - lastBoardCheck > BOARD_INTERVAL_MS) {
    lastBoardCheck = now;
    await runCheck("board check", watchReadyToApprove);
  }

  if (now - lastMailCheck > MAIL_INTERVAL_MS) {
    lastMailCheck = now;
    await runCheck("mail check", checkMail);
  }

  if (now - lastPipelineRun > PIPELINE_INTERVAL_MS) {
    lastPipelineRun = now;
    startPipelineRun();
  }

  await runCheck("daily report", sendDailyReportIfDue);
}
