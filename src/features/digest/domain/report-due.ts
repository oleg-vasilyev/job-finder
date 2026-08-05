import { localDay } from "#digest/domain/local-day.ts";


// Local hour the report goes out.
const REPORT_HOUR = 11;

// True once per day, from REPORT_HOUR onwards. The day it last fired is passed
// in rather than read here, so a restart cannot produce a second report and the
// rule stays a function of two arguments.
export function isReportDue(now: Date, lastSentDay: string | undefined): boolean {
  if (now.getHours() < REPORT_HOUR) {
    return false;
  }

  return lastSentDay !== localDay(now);
}
