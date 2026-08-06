import { beforeEach, describe, expect, it, vi } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { ChromePdfStub } from "#shared/chrome-pdf/chrome-pdf.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { EnvStub } from "#shared/config/env.stub.ts";
import type { CvProfile } from "#application/domain/cv-profile.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const chromePdf = new ChromePdfStub();
const configuration = new ConfigInstanceStub();
const env = new EnvStub();

const mkdirSyncSpy = vi.fn();
const writeFileSyncSpy = vi.fn();
const packageSlugSpy = vi.fn();
const renderCvHtmlSpy = vi.fn();
const formAnswersFileSpy = vi.fn();

vi.mock("node:fs", () => ({
  mkdirSync: (path: string, options: unknown) => mkdirSyncSpy(path, options),
  writeFileSync: (path: string, data: string, encoding: string) =>
    writeFileSyncSpy(path, data, encoding),
}));

vi.mock("#shared/chrome-pdf/chrome-pdf.ts", () => chromePdf.module);

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/config/env.ts", () => env.module);

vi.mock("#application/domain/package-slug.ts", () => ({
  packageSlug: (text: string) => packageSlugSpy(text),
}));

vi.mock("#application/render/cv-html.ts", () => ({
  renderCvHtml: (profile: unknown, tailoring: unknown) => renderCvHtmlSpy(profile, tailoring),
}));

vi.mock("#application/render/package-comment.ts", () => ({
  formAnswersFile: (tailoring: unknown) => formAnswersFileSpy(tailoring),
}));

const { writePackageFolder } = await import("#application/io/package-folder.ts");

const profile: CvProfile = {
  identity: {
    name: "Alex Doe",
    location: "Tbilisi",
    linkedin: "https://linkedin.com/in/alexdoe",
    email: "alex@example.com",
    languages: [],
  },
  education: [],
  certifications: [],
  speaking: [],
};

const tailoring: Tailoring = {
  language: "en",
  headline: "Frontend Lead",
  summary: "Ten years.",
  skills: {},
  experience: [],
  cover_letter: "Dear Acme,",
  form_answers: { why_us: "Because." },
};

const job = (fields: Partial<JobRecord> = {}): JobRecord => ({
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "",
  salary: "",
  tags: "",
  posted_at: null,
  found_at: "2026-08-01",
  status: JobStatus.OnBoard,
  score: 82,
  score_json: null,
  trello_card_id: "card-1",
  package_dir: null,
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

const written = (name: string): string | undefined =>
  writeFileSyncSpy.mock.calls.find((call) => String(call[0]).endsWith(name))?.[1] as
    | string
    | undefined;

describe("writePackageFolder()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configuration.config.packages.outDir = "out/packages";
    packageSlugSpy.mockImplementation((text: string) => `slug(${text})`);
    renderCvHtmlSpy.mockReturnValue("<html>cv</html>");
    formAnswersFileSpy.mockReturnValue("**why_us**: Because.");
  });

  it("should put the folder under the configured package directory", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(mkdirSyncSpy.mock.calls[0]?.[0]).toMatch(/out[\\/]packages[\\/]/);
  });

  it("should build the path from the project root, not from the working directory", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(mkdirSyncSpy.mock.calls[0]?.[0]).toMatch(/project[\\/]out/);
  });

  it("should name the folder after the job and its company", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(mkdirSyncSpy.mock.calls[0]?.[0]).toMatch(/7-slug\(Acme\)$/);
  });

  it("should slug the company name rather than use it raw in a path", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(packageSlugSpy).toHaveBeenCalledWith("Acme");
  });

  it("should create the folder even when its parents are missing", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(mkdirSyncSpy.mock.calls[0]?.[1]).toEqual({ recursive: true });
  });

  it("should return the folder it wrote into", () => {
    expect(writePackageFolder(job(), profile, tailoring)).toMatch(/7-slug\(Acme\)$/);
  });

  it("should save the model's reply, so a re-attach needs no second call", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(JSON.parse(written("tailoring.json") ?? "")).toEqual(tailoring);
  });

  it("should indent the saved reply, since a human reads it in the folder", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(written("tailoring.json")).toContain('\n  "language": "en"');
  });

  it("should write the cover letter as its own file", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(written("cover_letter.md")).toBe("Dear Acme,");
  });

  it("should write the form answers as rendered, not as raw JSON", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(written("form_answers.md")).toBe("**why_us**: Because.");
  });

  it("should render the answers file from the tailoring it was given", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(formAnswersFileSpy).toHaveBeenCalledWith(tailoring);
  });

  it("should write the CV as HTML first, since the PDF is made from the file", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(written("cv.html")).toBe("<html>cv</html>");
  });

  it("should render the CV from the profile and the tailoring", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(renderCvHtmlSpy).toHaveBeenCalledWith(profile, tailoring);
  });

  it("should write every file as UTF-8, since names carry accents", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(writeFileSyncSpy.mock.calls.map(([, , encoding]) => encoding)).toEqual([
      "utf8",
      "utf8",
      "utf8",
      "utf8",
    ]);
  });

  it("should print the CV from the HTML it just wrote", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(chromePdf.htmlToPdfSpy.mock.calls[0]?.[0]).toMatch(/cv\.html$/);
  });

  it("should name the PDF after the candidate and the company, which is what a recruiter files", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(chromePdf.pdfWrittenTo()).toMatch(/slug\(Alex Doe\)_CV_slug\(Acme\)\.pdf$/);
  });

  it("should put the PDF in the same folder as everything else", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(chromePdf.pdfWrittenTo()).toMatch(/7-slug\(Acme\)[\\/][^\\/]+\.pdf$/);
  });

  it("should slug the company once and reuse it, so folder and file cannot disagree", () => {
    writePackageFolder(job(), profile, tailoring);

    expect(packageSlugSpy.mock.calls.map(([text]) => text)).toEqual(["Acme", "Alex Doe"]);
  });
});
