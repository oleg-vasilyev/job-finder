import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { htmlToPdf } from "#shared/chrome-pdf/chrome-pdf.ts";
import { config } from "#shared/config/config-instance.ts";
import { rootDir } from "#shared/config/env.ts";
import { packageSlug } from "#application/domain/package-slug.ts";
import { renderCvHtml } from "#application/render/cv-html.ts";
import { formAnswersFile } from "#application/render/package-comment.ts";
import type { CvProfile } from "#application/domain/cv-profile.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


// Indent the saved tailoring so a human can read it in the package folder.
const JSON_INDENT = 2;

// One folder per job, holding everything the candidate needs to apply by hand:
// the model's reply as it came, the letter, the answers, and the PDF.
export function writePackageFolder(
  job: JobRecord,
  profile: CvProfile,
  tailoring: Tailoring
): string {
  const companySlug = packageSlug(job.company);
  const dir = resolve(rootDir, config.packages.outDir, `${job.id}-${companySlug}`);
  mkdirSync(dir, { recursive: true });

  writeFileSync(
    resolve(dir, "tailoring.json"),
    JSON.stringify(tailoring, null, JSON_INDENT),
    "utf8"
  );
  writeFileSync(resolve(dir, "cover_letter.md"), tailoring.cover_letter, "utf8");
  writeFileSync(resolve(dir, "form_answers.md"), formAnswersFile(tailoring), "utf8");

  const htmlPath = resolve(dir, "cv.html");
  writeFileSync(htmlPath, renderCvHtml(profile, tailoring), "utf8");
  htmlToPdf(
    htmlPath,
    resolve(dir, `${packageSlug(profile.identity.name)}_CV_${companySlug}.pdf`)
  );

  return dir;
}
