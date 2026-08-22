import { config } from "#shared/config/config-instance.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { getUpdates, type TelegramEnvelope, type Update } from "#shared/telegram/telegram-client.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { sendDailyReportIfDue } from "#digest/daily.ts";
import { checkMail } from "#mail/mailmon.ts";
import { dueChecks, startingSchedule, type CheckSchedule } from "#bot/domain/check-schedule.ts";
import { watchReadyToApprove } from "#bot/io/chat/flows.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";
import type { Dispatcher } from "#bot/io/chat/dispatch.ts";
import type { PipelineRunner } from "#bot/io/pipeline-run.ts";


const log = createLogger("listener");

const POLL_RETRY_MS = 10000;

const FIRST_OFFSET = 0;

const refusalOf = (envelope: TelegramEnvelope<Update[]>): string =>
  `getUpdates refused with ${String(envelope.error_code)}: ${String(envelope.description)}`;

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

export function createScheduler(parts: SchedulerParts): Scheduler {
  const { alerts, dispatcher, pipeline } = parts;
  const now = parts.now ?? Date.now;

  let offset = FIRST_OFFSET;
  let schedule: CheckSchedule = startingSchedule(now(), config.schedule);

  const handleOne = async (update: Update): Promise<void> => {
    try {
      await dispatcher.handle(update);
    } catch (e) {
      log.error(`update ${String(update.update_id)} failed — ${(e as Error).message}`);
    }
  };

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
    async pollOnce(): Promise<void> {
      try {
        const envelope = await getUpdates(offset);
        if (!envelope.ok) {
          throw new Error(refusalOf(envelope));
        }

        for (const update of envelope.result ?? []) {
          await handleOne(update);
          offset = update.update_id + 1;
        }

        alerts.noteSuccess("telegram");
      } catch (e) {
        log.error(`poll error — ${(e as Error).message}`);

        await alerts.noteFailure("telegram", e as Error);
        await sleep(POLL_RETRY_MS);
      }
    },

    async runDueChecks(): Promise<void> {
      const at = now();
      const due = dueChecks(schedule, at, config.schedule);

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
