import { escapeHtml } from "#shared/text/html-escape.ts";
import type { CvProfile } from "#application/domain/cv-profile.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


// The CV's language is the *job's* language, picked per job by the tailoring —
// a different axis from the bot's interface language, which is what copy.en.ts
// holds. That is why these section headings live here and not in the copy table.
const HEADINGS = {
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

export function renderCvHtml(profile: CvProfile, tailoring: Tailoring): string {
  const identity = profile.identity;
  const lang = tailoring.language === "ru" ? "ru" : "en";
  const headings = HEADINGS[lang];

  const skillsRows = Object.entries(tailoring.skills)
    .filter(([, items]) => Array.isArray(items) && items.length > 0)
    .map(
      ([group, items]) =>
        `<tr><td class="sg">${escapeHtml(group)}</td><td>${escapeHtml(items.join(", "))}</td></tr>`
    )
    .join("\n");

  const expBlocks = tailoring.experience
    .map(
      (job) => `
  <div class="job">
    <div class="jobhead"><span class="jt">${escapeHtml(job.title)}</span><span class="jp">${escapeHtml(job.period)}</span></div>
    <div class="jc">${escapeHtml(job.company)}</div>
    <ul>${job.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>
    ${job.stack ? `<div class="stack">${escapeHtml(job.stack)}</div>` : ""}
  </div>`
    )
    .join("\n");

  const education = profile.education.map((entry) => `<div>${escapeHtml(entry)}</div>`).join("");
  const certs = [...profile.certifications, ...profile.speaking]
    .map((entry) => `<li>${escapeHtml(entry)}</li>`)
    .join("");
  const langs = identity.languages.map((l) => `${l.lang} — ${l.level}`).join(" · ");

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
  <h1>${escapeHtml(identity.name)}</h1>
  <div class="headline">${escapeHtml(tailoring.headline)}</div>
  <div class="contacts">${escapeHtml(identity.location)} · ${escapeHtml(identity.linkedin.replace("https://", ""))} · ${escapeHtml(identity.email)}</div>
  <div class="summary">${escapeHtml(tailoring.summary)}</div>
  <h2>${headings.skills}</h2>
  <table class="skills">${skillsRows}</table>
  <h2>${headings.experience}</h2>
  ${expBlocks}
  <h2>${headings.education}</h2>
  ${education}
  <h2>${headings.certs}</h2>
  <ul class="certs">${certs}</ul>
  <h2>${headings.languages}</h2>
  <div>${escapeHtml(langs)}</div>
</body></html>`;
}
