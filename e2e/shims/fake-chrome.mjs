// Chrome, as far as `htmlToPdf` can tell: it takes the flags the real one takes,
// writes a PDF where `--print-to-pdf=` says, and exits 0.
//
// It does not render anything. What the bot needs from Chrome is a file at a
// path; what the PDF *looks* like is Chrome's business and no assertion here
// could speak for it. What is worth playing for real is everything downstream —
// the bytes being read back, uploaded as multipart and attached to a card.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const HOME = resolve(import.meta.dirname, "..");

const CALLS = resolve(HOME, "chrome-calls.jsonl");

const NO_TARGET = 3;

const PDF = [
  "%PDF-1.4",
  "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
  "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
  "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj",
  "trailer<</Root 1 0 R>>",
  "%%EOF",
  "",
].join("\n");

const args = process.argv.slice(2);

const valueOf = (flag) => args.find((arg) => arg.startsWith(flag))?.slice(flag.length);

const pdfPath = valueOf("--print-to-pdf=");
const pageUrl = args.at(-1) ?? "";

// The page is read back rather than ignored: a run that pointed Chrome at a file
// that was never written has to fail here, not later with an empty PDF.
const page = pageUrl.startsWith("file:") ? readFileSync(fileURLToPath(pageUrl), "utf8") : "";

appendFileSync(
  CALLS,
  JSON.stringify({ args, pageUrl, pageChars: page.length }) + "\n",
  "utf8"
);

if (pdfPath === undefined) {
  process.stderr.write("the fake chrome was given no --print-to-pdf target");
  process.exit(NO_TARGET);
}

writeFileSync(pdfPath, PDF, "utf8");
