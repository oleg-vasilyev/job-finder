import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { config } from "../shared/config.ts";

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
    { encoding: "utf8", timeout: 60000 }
  );
  if (result.error) throw result.error;
  if (!existsSync(pdfPath)) {
    throw new Error(`chrome did not produce PDF: ${result.stderr?.slice(0, 500)}`);
  }
}
