import { createLogger } from "#shared/logging/logger.ts";
import { botState, jobs, runs } from "#shared/repository/repository-instance.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { boardUrl } from "#shared/trello/trello-client.ts";
import { coverageStart } from "#digest/domain/coverage-window.ts";
import { localDay } from "#digest/domain/local-day.ts";
import { isReportDue } from "#digest/domain/report-due.ts";
import { buildDailyReport } from "#digest/render/daily-report.ts";


const log = createLogger("daily");

// The key remembering the day the report last went out.
const LAST_SENT_KEY = "daily_report_sent_on";

export async function sendDailyReportIfDue(now = new Date()): Promise<void> {
  if (!isReportDue(now, botState.get(LAST_SENT_KEY))) {
    return;
  }

  const totals = runs.totalsSince(coverageStart(now));

  await sendTelegram(buildDailyReport(totals, jobs.countOnBoard(), boardUrl));

  // Marked only after Telegram accepted it, so a failed send is retried on the
  // next tick instead of being silently skipped for the day.
  botState.set(LAST_SENT_KEY, localDay(now));
  log.info("daily report sent");
}
