import { copy } from "#digest/copy.en.ts";


// Below this percentage a rounded number would read as "0%", so keep a decimal.
const KEEP_DECIMAL_BELOW_PERCENT = 10;

const PER_CENT = 100;

// Percentages here are routinely below 1, where "0%" would read as nothing
// found at all; keep a decimal until the number is big enough not to need it.
export function percentage(part: number, whole: number): string {
  if (whole === 0) {
    return copy.shareOfNothing;
  }

  const value = (part / whole) * PER_CENT;

  return value >= KEEP_DECIMAL_BELOW_PERCENT ? `${Math.round(value)}%` : `${value.toFixed(1)}%`;
}
