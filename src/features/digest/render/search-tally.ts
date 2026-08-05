import { copy } from "#digest/copy.en.ts";


const ONE = 1;

// The plural lives here rather than in the copy table: a table that decides
// between two of its own entries is compared against itself, and no spec can
// catch it choosing wrongly.
export function searchTally(passes: number): string {
  return `${passes} ${passes === ONE ? copy.searchOne : copy.searchMany}`;
}
