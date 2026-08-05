import { localDay } from "#digest/domain/local-day.ts";


const REPORT_HOUR_LOCAL = 11;


export function isReportDue(now: Date, lastSentDay: string | undefined): boolean {
  if (now.getHours() < REPORT_HOUR_LOCAL) {
    return false;
  }

  return lastSentDay !== localDay(now);
}
