// A day of searching, as a period rather than a clock time: whatever was
// recorded since yesterday's report time.
const HOURS_COVERED = 24;
const MS_PER_HOUR = 60 * 60 * 1000;

// "YYYY-MM-DD HH:MM:SS" — what an ISO timestamp is cut down to, dropping the
// milliseconds and the zone marker the rows do not carry.
const SQL_TIMESTAMP_CHARS = 19;

// The timestamp the runs table is queried from, in the format SQLite stores.
export function coverageStart(now: Date): string {
  const since = new Date(now.getTime() - HOURS_COVERED * MS_PER_HOUR);

  return since.toISOString().replace("T", " ").slice(0, SQL_TIMESTAMP_CHARS);
}
