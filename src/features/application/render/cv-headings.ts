import { CvLanguage } from "#application/domain/application-states.ts";


export interface CvHeadings {
  skills: string;
  experience: string;
  education: string;
  certs: string;
  languages: string;
}

const HEADINGS: Record<CvLanguage, CvHeadings> = {
  en: {
    skills: "Skills",
    experience: "Experience",
    education: "Education",
    certs: "Certifications & speaking",
    languages: "Languages",
  },
  ru: {
    skills: "Навыки",
    experience: "Опыт",
    education: "Образование",
    certs: "Сертификаты и доклады",
    languages: "Языки",
  },
};

export function cvHeadings(language: CvLanguage): CvHeadings {
  return HEADINGS[language];
}
