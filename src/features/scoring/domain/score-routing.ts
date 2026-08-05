export type ScoreStatus = "scored" | "archived";

// Where a scored job goes. Archiving rather than deleting is what lets the
// threshold be lowered later and the jobs be re-read.
export function routeScore(score: number, reviewThreshold: number): ScoreStatus {
  return score >= reviewThreshold ? "scored" : "archived";
}
