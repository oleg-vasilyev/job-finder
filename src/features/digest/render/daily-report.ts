import { copy } from "#digest/copy.en.ts";
import { percentage } from "#digest/render/percentage.ts";
import { searchTally } from "#digest/render/search-tally.ts";
import type { RunTotals } from "#shared/repository/repository-contract.ts";


const NOTHING = 0;

export function buildDailyReport(totals: RunTotals, onBoard: number, boardUrl: string): string {
  if (totals.passes === NOTHING) {
    return copy.idleReport();
  }

  return copy.dailyReport(
    copy.seenAcross(String(totals.fetched), searchTally(totals.passes)),
    copy.matchedShare(String(totals.relevant), percentage(totals.relevant, totals.fetched)),
    String(totals.added),
    String(totals.boarded),
    totals.boarded === NOTHING ? copy.quietDay : copy.noQuietDay,
    String(onBoard),
    boardUrl
  );
}
