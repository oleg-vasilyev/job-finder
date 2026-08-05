export interface CvLanguage {
  lang: string;
  level: string;
}

// The slice of profile.yaml the CV is built from. The rest of the file — the
// targets, the scoring hints — reaches the model as raw text and never gets
// read field by field, which is why only these are typed.
export interface CvProfile {
  identity: {
    name: string;
    location: string;
    linkedin: string;
    email: string;
    languages: CvLanguage[];
  };
  education: string[];
  certifications: string[];
  speaking: string[];
}

const REQUIRED_IDENTITY = ["name", "location", "linkedin", "email"] as const;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : [];

const asLanguages = (value: unknown): CvLanguage[] =>
  Array.isArray(value)
    ? value.map((entry) => {
        const language = asRecord(entry);

        return { lang: String(language["lang"] ?? ""), level: String(language["level"] ?? "") };
      })
    : [];

// A profile without a name renders a CV with no name on it, which is worse than
// not rendering one — the PDF looks finished. The lists are optional because a
// profile with no certifications is a normal profile.
export function toCvProfile(value: unknown): CvProfile {
  const profile = asRecord(value);
  const identity = asRecord(profile["identity"]);

  const missing = REQUIRED_IDENTITY.filter((field) => typeof identity[field] !== "string");
  if (missing.length > 0) {
    throw new Error(
      `profile.yaml is missing ${missing.map((field) => `identity.${field}`).join(", ")}`
    );
  }

  return {
    identity: {
      name: String(identity["name"]),
      location: String(identity["location"]),
      linkedin: String(identity["linkedin"]),
      email: String(identity["email"]),
      languages: asLanguages(identity["languages"]),
    },
    education: asStrings(profile["education"]),
    certifications: asStrings(profile["certifications"]),
    speaking: asStrings(profile["speaking"]),
  };
}
