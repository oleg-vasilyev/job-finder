// The scorer's verdict as the card reads it back. Every field is optional
// because the row was written by a language model: a verdict with no `gaps` is
// a card with an empty line, not a broken sync.
export interface ScoreAnalysis {
  summary?: string;
  matched: string[];
  gaps: string[];
  redFlags: string[];
  roleType?: string;
}

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : [];

const asText = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

// A row with no score_json is a job that reached the board without a verdict,
// which the empty analysis renders as a card of dashes. Malformed JSON is not
// tolerated: we wrote it, so it can only be corruption.
export function toScoreAnalysis(scoreJson: string | null): ScoreAnalysis {
  const parsed: unknown = JSON.parse(scoreJson ?? "{}");
  const fields = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};

  return {
    summary: asText(fields["summary"]),
    matched: asStrings(fields["matched"]),
    gaps: asStrings(fields["gaps"]),
    redFlags: asStrings(fields["red_flags"]),
    roleType: asText(fields["role_type"]),
  };
}
