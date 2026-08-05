export const FormScan = {
  NotScannable: "not-scannable",
  NoFields: "no-fields",
  Failed: "failed",
  Answered: "answered",
} as const;

export type FormScan = (typeof FormScan)[keyof typeof FormScan];

export const CvLanguage = {
  English: "en",
  Russian: "ru",
} as const;

export type CvLanguage = (typeof CvLanguage)[keyof typeof CvLanguage];

export const Control = {
  Input: "input",
  Textarea: "textarea",
  Select: "select",
} as const;

export type Control = (typeof Control)[keyof typeof Control];

export const NOT_A_QUESTION = ["hidden", "file", "submit", "button", "search"];

export const REQUIRED_ATTRIBUTE = "true";
