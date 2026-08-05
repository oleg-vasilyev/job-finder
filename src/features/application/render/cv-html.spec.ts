import { beforeEach, describe, expect, it, vi } from "vitest";
import { HtmlEscapeStub } from "#shared/text/html-escape.stub.ts";
import type { CvProfile } from "#application/domain/cv-profile.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";


const escaping = new HtmlEscapeStub();

vi.mock("#shared/text/html-escape.ts", () => escaping.module);

const { renderCvHtml } = await import("#application/render/cv-html.ts");

const profile = (fields: Partial<CvProfile> = {}): CvProfile => ({
  identity: {
    name: "Alex Doe",
    location: "Tbilisi, Georgia",
    linkedin: "https://linkedin.com/in/alexdoe",
    email: "alex@example.com",
    languages: [{ lang: "English", level: "C1" }],
  },
  education: ["BSc, Some University"],
  certifications: ["CKAD"],
  speaking: ["JSConf 2024"],
  ...fields,
});

const tailoring = (fields: Partial<Tailoring> = {}): Tailoring => ({
  language: "en",
  headline: "Frontend Lead",
  summary: "Ten years of frontend.",
  skills: { core: ["React", "TypeScript"] },
  experience: [
    {
      company: "Acme",
      title: "Lead Engineer",
      period: "2022 — Present",
      bullets: ["Led a team of six"],
      stack: "React",
    },
  ],
  cover_letter: "Dear Acme,",
  form_answers: { why_us: "Because." },
  ...fields,
});

const headingsIn = (html: string): string[] =>
  [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map(([, heading]) => heading ?? "");

describe("renderCvHtml()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    escaping.escapeHtmlSpy.mockImplementation((text) => text);
  });

  it("should head the document with the candidate's name", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain("<h1>Alex Doe</h1>");
  });

  it("should carry the headline the tailoring chose", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain(
      '<div class="headline">Frontend Lead</div>'
    );
  });

  it("should carry the tailored summary", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain(
      '<div class="summary">Ten years of frontend.</div>'
    );
  });

  it("should build the contact line out of location, linkedin and email", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain(
      '<div class="contacts">Tbilisi, Georgia · linkedin.com/in/alexdoe · alex@example.com</div>'
    );
  });

  it("should drop the scheme from the linkedin address, which is noise in print", () => {
    expect(renderCvHtml(profile(), tailoring())).not.toContain("https://linkedin.com");
  });

  it("should write one row per skill group, with the items joined", () => {
    const html = renderCvHtml(profile(), tailoring());

    expect(html).toContain('<tr><td class="sg">core</td><td>React, TypeScript</td></tr>');
  });

  it("should leave out a skill group the tailoring emptied", () => {
    const html = renderCvHtml(profile(), tailoring({ skills: { core: ["React"], testing: [] } }));

    expect(html).not.toContain("testing");
  });

  it("should survive a skill group the model sent as nothing at all", () => {
    const skills = { core: ["React"], testing: null } as unknown as Tailoring["skills"];

    expect(() => renderCvHtml(profile(), tailoring({ skills }))).not.toThrow();
  });

  it("should write each job's title and period", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain(
      '<span class="jt">Lead Engineer</span><span class="jp">2022 — Present</span>'
    );
  });

  it("should write each job's company", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain('<div class="jc">Acme</div>');
  });

  it("should write a bullet per achievement", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain("<li>Led a team of six</li>");
  });

  it("should run the bullets together, since each is already a list item", () => {
    const experience = [
      { company: "Acme", title: "Lead", period: "2022", bullets: ["One", "Two"] },
    ];

    expect(renderCvHtml(profile(), tailoring({ experience }))).toContain(
      "<li>One</li><li>Two</li>"
    );
  });

  it("should put each skill group on its own line", () => {
    const skills = { core: ["React"], testing: ["Vitest"] };

    expect(renderCvHtml(profile(), tailoring({ skills }))).toContain(
      '<td>React</td></tr>\n<tr><td class="sg">testing</td>'
    );
  });

  it("should put each job on its own line", () => {
    const experience = [
      { company: "Acme", title: "Lead", period: "2022", bullets: [] },
      { company: "Globex", title: "Engineer", period: "2019", bullets: [] },
    ];

    expect(renderCvHtml(profile(), tailoring({ experience }))).toContain(
      '</div>\n\n  <div class="job">'
    );
  });

  it("should run the education entries together", () => {
    const withTwo = profile({ education: ["BSc, Some University", "MSc, Another"] });

    expect(renderCvHtml(withTwo, tailoring())).toContain(
      "<div>BSc, Some University</div><div>MSc, Another</div>"
    );
  });

  it("should write the stack line when the job names one", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain('<div class="stack">React</div>');
  });

  it("should leave out the stack line when the job names none", () => {
    const experience = [{ company: "Acme", title: "Lead", period: "2022", bullets: [] }];

    expect(renderCvHtml(profile(), tailoring({ experience }))).not.toContain('class="stack"');
  });

  it("should put nothing at all where the stack line would have been", () => {
    const experience = [{ company: "Acme", title: "Lead", period: "2022", bullets: [] }];

    expect(renderCvHtml(profile(), tailoring({ experience }))).toContain(
      "<ul></ul>\n    \n  </div>"
    );
  });

  it("should list education", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain("<div>BSc, Some University</div>");
  });

  it("should list certifications and talks together", () => {
    const html = renderCvHtml(profile(), tailoring());

    expect(html).toContain("<li>CKAD</li><li>JSConf 2024</li>");
  });

  it("should write each language with its level", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain("<div>English — C1</div>");
  });

  it("should separate several languages", () => {
    const languages = [
      { lang: "English", level: "C1" },
      { lang: "Georgian", level: "A2" },
    ];
    const withLanguages = profile({ identity: { ...profile().identity, languages } });

    expect(renderCvHtml(withLanguages, tailoring())).toContain(
      "<div>English — C1 · Georgian — A2</div>"
    );
  });

  it("should head every section, in order, in English by default", () => {
    expect(headingsIn(renderCvHtml(profile(), tailoring()))).toEqual([
      "Skills",
      "Experience",
      "Education",
      "Certifications & speaking",
      "Languages",
    ]);
  });

  it("should head every section in Russian when the tailoring is Russian", () => {
    expect(headingsIn(renderCvHtml(profile(), tailoring({ language: "ru" })))).toEqual([
      "Навыки",
      "Опыт",
      "Образование",
      "Сертификаты и доклады",
      "Языки",
    ]);
  });

  it("should declare the document's language, so a reader hyphenates it right", () => {
    expect(renderCvHtml(profile(), tailoring({ language: "ru" }))).toContain('<html lang="ru">');
  });

  it("should fall back to English for a language the CV has no headings for", () => {
    const language = "de" as Tailoring["language"];

    expect(renderCvHtml(profile(), tailoring({ language }))).toContain("<h2>Experience</h2>");
  });

  it("should size the page for A4, since this is printed", () => {
    expect(renderCvHtml(profile(), tailoring())).toContain("size: A4");
  });

  it("should escape the candidate's name, which is user data", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain("<h1>«Alex Doe»</h1>");
  });

  it("should escape every piece of experience text", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain("<li>«Led a team of six»</li>");
  });

  it("should escape the skills, group name and items alike", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain(
      '<td class="sg">«core»</td><td>«React, TypeScript»</td>'
    );
  });

  it("should escape each education entry", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain("<div>«BSc, Some University»</div>");
  });

  it("should escape the certifications and the talks", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain("<li>«CKAD»</li><li>«JSConf 2024»</li>");
  });

  it("should escape the language line once it is joined, not each part of it", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain("<div>«English — C1»</div>");
  });

  it("should escape the summary and the headline", () => {
    escaping.mark();
    const html = renderCvHtml(profile(), tailoring());

    expect(html).toContain('<div class="summary">«Ten years of frontend.»</div>');
  });

  it("should not send the section headings through the escaper, they are ours", () => {
    escaping.mark();

    expect(renderCvHtml(profile(), tailoring())).toContain("<h2>Experience</h2>");
  });
});
