export interface Tailoring {
  language: "en" | "ru";
  headline: string;
  summary: string;
  skills: Record<string, string[]>;
  experience: Array<{
    company: string;
    title: string;
    period: string;
    bullets: string[];
    stack?: string;
  }>;
  cover_letter: string;
  form_answers: Record<string, string>;
}
