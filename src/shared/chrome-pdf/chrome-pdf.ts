import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { config } from "#shared/config/config-instance.ts";


const PDF_TIMEOUT_MS = 60000;

const ERROR_TRUNC = 500;

const CLEAN_EXIT = 0;

const WRAPPER_SCRIPTS = [".cmd", ".bat"];

const isWrapperScript = (chromePath: string): boolean =>
  WRAPPER_SCRIPTS.some((extension) => chromePath.toLowerCase().endsWith(extension));

const asOneCommand = (parts: string[]): string => parts.map((part) => `"${part}"`).join(" ");

const runChrome = (chromePath: string, args: string[]): SpawnSyncReturns<string> => {
  const options = { encoding: "utf8", timeout: PDF_TIMEOUT_MS } as const;

  return isWrapperScript(chromePath)
    ? spawnSync(asOneCommand([chromePath, ...args]), { ...options, shell: true })
    : spawnSync(chromePath, args, options);
};

export function htmlToPdf(htmlPath: string, pdfPath: string): void {
  const result = runChrome(config.packages.chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--no-pdf-header-footer",
    `--print-to-pdf=${pdfPath}`,
    pathToFileURL(htmlPath).href,
  ]);
  if (result.error) {
    throw result.error;
  }

  if (result.status !== CLEAN_EXIT) {
    throw new Error(
      `chrome exited with ${String(result.status)}: ${result.stderr?.slice(0, ERROR_TRUNC)}`
    );
  }

  if (!existsSync(pdfPath)) {
    throw new Error(`chrome did not produce PDF: ${result.stderr?.slice(0, ERROR_TRUNC)}`);
  }
}
