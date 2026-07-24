import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { rootDir } from "../../shared/env.ts";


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

const L = {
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

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function loadProfile(): Record<string, any> {
  return parse(readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8"));
}

export function renderCvHtml(profile: Record<string, any>, t: Tailoring): string {
  const id = profile.identity;
  const lang = t.language === "ru" ? "ru" : "en";
  const labels = L[lang];

  const skillsRows = Object.entries(t.skills)
    .filter(([, items]) => items && items.length > 0)
    .map(
      ([group, items]) =>
        `<tr><td class="sg">${esc(group)}</td><td>${esc(items.join(", "))}</td></tr>`
    )
    .join("\n");

  const expBlocks = t.experience
    .map(
      (e) => `
  <div class="job">
    <div class="jobhead"><span class="jt">${esc(e.title)}</span><span class="jp">${esc(e.period)}</span></div>
    <div class="jc">${esc(e.company)}</div>
    <ul>${e.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
    ${e.stack ? `<div class="stack">${esc(e.stack)}</div>` : ""}
  </div>`
    )
    .join("\n");

  const education = (profile.education ?? []).map((e: string) => `<div>${esc(e)}</div>`).join("");
  const certs = [...(profile.certifications ?? []), ...(profile.speaking ?? [])]
    .map((c: string) => `<li>${esc(c)}</li>`)
    .join("");
  const langs = (id.languages ?? [])
    .map((l: any) => `${l.lang} — ${l.level}`)
    .join(" · ");

  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 14mm 16mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10.2pt; color: #222; line-height: 1.45; }
  h1 { font-size: 21pt; color: #16425b; letter-spacing: 0.2px; }
  .headline { font-size: 11.5pt; color: #16425b; margin-top: 2px; }
  .contacts { font-size: 9pt; color: #555; margin: 4px 0 10px; }
  .summary { margin-bottom: 10px; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 1.1px; color: #16425b;
       border-bottom: 1px solid #d5dde3; padding-bottom: 2px; margin: 10px 0 6px; }
  table.skills { border-collapse: collapse; width: 100%; }
  table.skills td { vertical-align: top; padding: 1px 0; }
  td.sg { font-weight: 600; width: 110px; color: #333; text-transform: capitalize; }
  .job { margin-bottom: 8px; page-break-inside: avoid; }
  .jobhead { display: flex; justify-content: space-between; }
  .jt { font-weight: 600; }
  .jp { color: #666; font-size: 9pt; }
  .jc { color: #16425b; font-size: 9.5pt; margin-bottom: 2px; }
  ul { margin: 2px 0 2px 16px; }
  li { margin-bottom: 1.5px; }
  .stack { font-size: 8.8pt; color: #666; font-style: italic; }
  .certs li { margin-bottom: 1px; }
</style></head><body>
  <h1>${esc(id.name)}</h1>
  <div class="headline">${esc(t.headline)}</div>
  <div class="contacts">${esc(id.location)} · ${esc(id.linkedin.replace("https://", ""))} · ${esc(id.email)}</div>
  <div class="summary">${esc(t.summary)}</div>
  <h2>${labels.skills}</h2>
  <table class="skills">${skillsRows}</table>
  <h2>${labels.experience}</h2>
  ${expBlocks}
  <h2>${labels.education}</h2>
  ${education}
  <h2>${labels.certs}</h2>
  <ul class="certs">${certs}</ul>
  <h2>${labels.languages}</h2>
  <div>${esc(langs)}</div>
</body></html>`;
}
