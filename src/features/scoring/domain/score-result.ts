// One scored job as the model returns it. Stored verbatim in score_json, so
// every field a prompt promises has to be here.
export interface ScoreResult {
  id: number;
  score: number;
  role_type: "ic" | "em";
  matched: string[];
  gaps: string[];
  red_flags: string[];
  summary: string;
}

// The scorer is a language model: a reply that parses as JSON can still be
// missing the two fields the row is written from. Those two are checked and the
// rest is stored as it came, because a missing `gaps` costs nothing and a
// missing `id` writes the score onto the wrong job.
export function isScoreResult(value: unknown): value is ScoreResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const fields = value as Record<string, unknown>;

  return typeof fields["id"] === "number" && typeof fields["score"] === "number";
}
