import { COLUMNS } from "#shared/trello/board-columns.ts";


// Which column a freshly scored job lands in. Above the preparation threshold
// it goes to Inbox, where the packager picks it up; below it, to Review, where
// the decision is the candidate's.
export function columnForScore(score: number, prepareThreshold: number): string {
  return score >= prepareThreshold ? COLUMNS.inbox : COLUMNS.review;
}
