import { createLogger } from "#shared/logging/logger.ts";
import { getUpdates } from "#shared/telegram/telegram-client.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { sendDailyReportIfDue } from "#digest/daily.ts";
import { checkMail } from "#mail/mailmon.ts";
import { dueChecks, startingSchedule, type CheckSchedule } from "#bot/domain/check-schedule.ts";
import { watchReadyToApprove } from "#bot/io/flows.ts";
import type { Alerts } from "#bot/io/alerts.ts";
import type { Dispatcher } from "#bot/io/dispatch.ts";
import type { PipelineRunner } from "#bot/io/pipeline-run.ts";


const log = createLogger("listener");

// Backoff after a failed long-poll.
const POLL_RETRY_MS = 10000;

const FIRST_OFFSET = 0;

export interface Scheduler {
  pollOnce(): Promise<void>;
  runDueChecks(): Promise<void>;
}

export interface SchedulerParts {
  alerts: Alerts;
  dispatcher: Dispatcher;
  pipeline: PipelineRunner;
  now?: () => number;
}

// The listener's only mutable state: where the long poll got to, and when each
// background check last ran. It lives in one object built by the composition
// root, so nothing else in the feature can reach it.
export function createScheduler(parts: SchedulerParts): Scheduler {
  const { alerts, dispatcher, pipeline } = parts;
  const now = parts.now ?? Date.now;

  let offset = FIRST_OFFSET;
  let schedule: CheckSchedule = startingSchedule(now());

  const runCheck = async (name: string, check: () => Promise<void>): Promise<void> => {
    try {
      await check();
      alerts.noteSuccess(name);
    } catch (e) {
      log.error(`${name} failed — ${(e as Error).message}`);
      await alerts.noteFailure(name, e as Error);
    }
  };

  return {
    // Long-poll once and dispatch every update; swallow poll errors with a backoff.
    async pollOnce(): Promise<void> {
      try {
        const { result } = await getUpdates(offset);
        for (const update of result ?? []) {
          offset = update.update_id + 1;
          await dispatcher.handle(update);
        }

        alerts.noteSuccess("telegram");
      } catch (e) {
        log.error(`poll error — ${(e as Error).message}`);

        // A failing poll means the chat is unreachable, so an alert about it
        // can't arrive either. Still recorded, so the message goes out once
        // we're back.
        await alerts.noteFailure("telegram", e as Error);
        await sleep(POLL_RETRY_MS);
      }
    },

    // Run the board, mail and job-search checks whenever their intervals come due.
    async runDueChecks(): Promise<void> {
      const at = now();
      const due = dueChecks(schedule, at);

      if (due.board) {
        schedule = { ...schedule, board: at };
        await runCheck("board check", watchReadyToApprove);
      }

      if (due.mail) {
        schedule = { ...schedule, mail: at };
        await runCheck("mail check", checkMail);
      }

      if (due.pipeline) {
        schedule = { ...schedule, pipeline: at };
        pipeline.start();
      }

      await runCheck("daily report", sendDailyReportIfDue);
    },
  };
}
