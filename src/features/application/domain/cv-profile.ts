import { asRecord, asStrings } from "#shared/parsing/parsed-values.ts";


export interface CvLanguage {
  lang: string;
  level: string;
}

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

const asLanguages = (value: unknown): CvLanguage[] =>
  Array.isArray(value)
    ? value.map((entry) => {
        const language = asRecord(entry);

        return { lang: String(language["lang"] ?? ""), level: String(language["level"] ?? "") };
      })
    : [];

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
