const HOURS_COVERED = 24;
const MS_PER_HOUR = 60 * 60 * 1000;

const SQL_TIMESTAMP_CHARS = "YYYY-MM-DD HH:MM:SS".length;


export function coverageStart(now: Date): string {
  const since = new Date(now.getTime() - HOURS_COVERED * MS_PER_HOUR);

  return since.toISOString().replace("T", " ").slice(0, SQL_TIMESTAMP_CHARS);
}
