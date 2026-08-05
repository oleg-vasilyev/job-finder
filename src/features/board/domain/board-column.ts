import { COLUMNS } from "#shared/trello/board-columns.ts";


export function columnForScore(score: number, prepareThreshold: number): string {
  return score >= prepareThreshold ? COLUMNS.inbox : COLUMNS.review;
}
