// The local calendar day, as YYYY-MM-DD. Not toISOString(), which is UTC and
// would roll the day over at the wrong moment for anyone west of Greenwich.
export function localDay(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${now.getFullYear()}-${month}-${day}`;
}
