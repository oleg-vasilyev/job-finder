export type ScoreStatus = "scored" | "archived";


export function routeScore(score: number, reviewThreshold: number): ScoreStatus {
  return score >= reviewThreshold ? "scored" : "archived";
}
