export interface ScoreResult {
  id: number;
  score: number;
  role_type: "ic" | "em";
  matched: string[];
  gaps: string[];
  red_flags: string[];
  summary: string;
}


export function isScoreResult(value: unknown): value is ScoreResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const fields = value as Record<string, unknown>;

  return typeof fields["id"] === "number" && typeof fields["score"] === "number";
}
