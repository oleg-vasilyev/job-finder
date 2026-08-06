import { copy } from "#digest/copy.en.ts";


const ONE = 1;


export function searchTally(passes: number): string {
  return copy.searchTally(String(passes), passes === ONE ? copy.searchOne : copy.searchMany);
}
