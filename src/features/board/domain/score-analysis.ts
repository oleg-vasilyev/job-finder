import { asRecord, asStrings, asText } from "#shared/parsing/parsed-values.ts";


export interface ScoreAnalysis {
  summary?: string;
  matched: string[];
  gaps: string[];
  redFlags: string[];
  roleType?: string;
}


export function toScoreAnalysis(scoreJson: string | null): ScoreAnalysis {
  const fields = asRecord(JSON.parse(scoreJson ?? "{}"));

  return {
    summary: asText(fields["summary"]),
    matched: asStrings(fields["matched"]),
    gaps: asStrings(fields["gaps"]),
    redFlags: asStrings(fields["red_flags"]),
    roleType: asText(fields["role_type"]),
  };
}
