import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { config } from "#shared/config/config-instance.ts";


// Give headless Chrome up to a minute to render and write the PDF.
const PDF_TIMEOUT_MS = 60000;

// How much of Chrome's stderr to surface when it fails to produce a PDF.
const ERROR_TRUNC = 500;

export function htmlToPdf(htmlPath: string, pdfPath: string): void {
  const result = spawnSync(
    config.packages.chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-pdf-header-footer",
      `--print-to-pdf=${pdfPath}`,
      pathToFileURL(htmlPath).href,
    ],
    { encoding: "utf8", timeout: PDF_TIMEOUT_MS }
  );
  if (result.error) {
    throw result.error;
  }

  if (!existsSync(pdfPath)) {
    throw new Error(`chrome did not produce PDF: ${result.stderr?.slice(0, ERROR_TRUNC)}`);
  }
}
