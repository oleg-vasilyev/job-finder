import { escapeHtml } from "#shared/text/html-escape.ts";
import { htmlLink, linkedHtml } from "#shared/text/html-links.ts";
import { CvLanguage } from "#application/domain/application-states.ts";
import { cvHeadings } from "#application/render/cv-headings.ts";
import type { CvProfile, CvProject } from "#application/domain/cv-profile.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


const projectNote = (project: CvProject): string => {
  if (!project.note) {
    return "";
  }

  return project.link ? htmlLink(project.link, project.note) : escapeHtml(project.note);
};

const projectBullets = (project: CvProject): string =>
  project.bullets.length === 0
    ? ""
    : `<ul>${project.bullets.map((bullet) => `<li>${linkedHtml(bullet)}</li>`).join("")}</ul>`;

const projectAside = (project: CvProject): string =>
  [project.period && escapeHtml(project.period), projectNote(project)]
    .filter((part) => part.length > 0)
    .join(" · ");

const projectBlock = (project: CvProject): string => `
  <div class="job">
    <div class="jobhead"><span class="jt">${escapeHtml(project.name)}</span><span class="jp">${projectAside(project)}</span></div>
    ${projectBullets(project)}
    ${project.stack ? `<div class="stack">${escapeHtml(project.stack)}</div>` : ""}
  </div>`;

const projectsSection = (projects: CvProject[], heading: string): string =>
  projects.length === 0 ? "" : `<h2>${heading}</h2>\n${projects.map(projectBlock).join("")}`;

export function renderCvHtml(profile: CvProfile, tailoring: Tailoring): string {
  const identity = profile.identity;
  const lang = tailoring.language === CvLanguage.Russian ? CvLanguage.Russian : CvLanguage.English;
  const headings = cvHeadings(lang);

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
       border-bottom: 1px solid #d5dde3; padding-bottom: 2px; margin: 10px 0 6px;
       break-after: avoid; page-break-after: avoid; }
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
  a { color: #16425b; text-decoration: none; }
</style></head><body>
  <h1>${escapeHtml(identity.name)}</h1>
  <div class="headline">${escapeHtml(tailoring.headline)}</div>
  <div class="contacts">${escapeHtml(identity.location)} · ${escapeHtml(identity.linkedin.replace("https://", ""))} · ${escapeHtml(identity.email)}</div>
  <div class="summary">${escapeHtml(tailoring.summary)}</div>
  <h2>${headings.skills}</h2>
  <table class="skills">${skillsRows}</table>
  ${projectsSection(profile.projects, headings.projects)}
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
