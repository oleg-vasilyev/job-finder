import { asRecord, asStrings, asText, asWritten } from "#shared/parsing/parsed-values.ts";
import { CvLanguage } from "#application/domain/application-states.ts";


export interface TailoredRole {
  company: string;
  title: string;
  period: string;
  bullets: string[];
  stack?: string;
}

export interface Tailoring {
  language: CvLanguage;
  headline: string;
  summary: string;
  skills: Record<string, string[]>;
  experience: TailoredRole[];
  cover_letter: string;
  form_answers: Record<string, string>;
}

const LANGUAGES = new Set<string>(Object.values(CvLanguage));

const asLanguage = (value: unknown): CvLanguage =>
  typeof value === "string" && LANGUAGES.has(value) ? (value as CvLanguage) : CvLanguage.English;

const asSkills = (value: unknown): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(asRecord(value)).map(([group, listed]) => [group, asStrings(listed)])
  );

const asAnswers = (value: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries(asRecord(value)).map(([question, answer]) => [question, asWritten(answer)])
  );

const asRole = (entry: unknown): TailoredRole => {
  const record = asRecord(entry);

  return {
    company: asWritten(record["company"]),
    title: asWritten(record["title"]),
    period: asWritten(record["period"]),
    bullets: asStrings(record["bullets"]),
    stack: asText(record["stack"]),
  };
};

const asExperience = (value: unknown): TailoredRole[] =>
  Array.isArray(value) ? value.map(asRole) : [];

export function toTailoring(reply: unknown): Tailoring {
  const record = asRecord(reply);

  return {
    language: asLanguage(record["language"]),
    headline: asWritten(record["headline"]),
    summary: asWritten(record["summary"]),
    skills: asSkills(record["skills"]),
    experience: asExperience(record["experience"]),
    cover_letter: asWritten(record["cover_letter"]),
    form_answers: asAnswers(record["form_answers"]),
  };
}
