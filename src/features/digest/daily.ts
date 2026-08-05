import { botState, jobs, runs } from "#shared/repository/repository-instance.ts";
import { boardUrl } from "#shared/trello/trello-client.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { createLogger } from "#shared/logging/logger.ts";
import type { RunTotals } from "#shared/repository/repository-contract.ts";


const log = createLogger("daily");

// Local hour the report goes out, and the key remembering the day it last did.
const REPORT_HOUR = 11;
const LAST_SENT_KEY = "daily_report_sent_on";

// A day of searching, as a period rather than a clock time: whatever was
// recorded since yesterday's report time.
const HOURS_COVERED = 24;
const MS_PER_HOUR = 60 * 60 * 1000;

// Below this percentage a rounded number would read as "0%", so keep a decimal.
const KEEP_DECIMAL_BELOW_PERCENT = 10;

// Where the "quiet day" note is spliced into the report's lines.
const QUIET_DAY_NOTE_LINE = 6;

function percent(part: number, whole: number): string {
  if (whole === 0) {
    return "—";
  }

  const value = (part / whole) * 100;

  // Percentages here are routinely below 1, where "0%" would read as nothing
  // found at all; keep a decimal until the number is big enough not to need it.
  return value >= KEEP_DECIMAL_BELOW_PERCENT
    ? `${Math.round(value)}%`
    : `${value.toFixed(1)}%`;
}

// Local calendar day, as YYYY-MM-DD. Not toISOString(), which would be UTC and
// would roll the day over at the wrong moment for anyone west of Greenwich.
function localDay(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${now.getFullYear()}-${month}-${day}`;
}

export function buildDailyReport(totals: RunTotals, onBoard: number): string {
  if (totals.passes === 0) {
    return [
      "Daily report",
      "",
      "No searches ran in the last 24 hours — the bot was not running.",
      "Its log is data/bot.log.",
    ].join("\n");
  }

  const lines = [
    "Daily report — last 24 hours",
    "",
    `Postings seen:    ${totals.fetched} across ${totals.passes} ${totals.passes === 1 ? "search" : "searches"}`,
    `Matched filter:   ${totals.relevant} (${percent(totals.relevant, totals.fetched)})`,
    `New to us:        ${totals.added}`,
    `Put on the board: ${totals.boarded}`,
    "",
    `Waiting for you on the board: ${onBoard}`,
    boardUrl,
  ];

  if (totals.boarded === 0) {
    lines.splice(
      QUIET_DAY_NOTE_LINE,
      0,
      "",
      "Nothing new cleared scoring — a quiet day, not a broken one."
    );
  }

  return lines.join("\n");
}

// True once per day, from REPORT_HOUR onwards. The day it last fired lives in
// the database, so a restart doesn't produce a second report.
function isDue(now: Date): boolean {
  if (now.getHours() < REPORT_HOUR) {
    return false;
  }

  return botState.get(LAST_SENT_KEY) !== localDay(now);
}

export async function sendDailyReportIfDue(now = new Date()): Promise<void> {
  if (!isDue(now)) {
    return;
  }

  const since = new Date(now.getTime() - HOURS_COVERED * MS_PER_HOUR);
  const totals = runs.totalsSince(since.toISOString().replace("T", " ").slice(0, 19));
  const onBoard = jobs.countOnBoard();

  await sendTelegram(buildDailyReport(totals, onBoard));

  // Marked only after Telegram accepted it, so a failed send is retried on the
  // next tick instead of being silently skipped for the day.
  botState.set(LAST_SENT_KEY, localDay(now));
  log.info("daily report sent");
}
