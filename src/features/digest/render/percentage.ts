import { copy } from "#digest/copy.en.ts";


const KEEP_DECIMAL_BELOW_PERCENT = 10;

const PER_CENT = 100;


export function percentage(part: number, whole: number): string {
  if (whole === 0) {
    return copy.shareOfNothing;
  }

  const value = (part / whole) * PER_CENT;

  return value >= KEEP_DECIMAL_BELOW_PERCENT ? `${Math.round(value)}%` : `${value.toFixed(1)}%`;
}
