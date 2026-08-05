// What the packaging model returns: one job's CV content, its cover letter and
// the answers to the usual form questions. Stored as tailoring.json in the
// package folder, so this shape is also what a re-attach reads back.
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
