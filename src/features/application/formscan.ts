import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { config } from "../../shared/config.ts";
import { rootDir } from "../../shared/env.ts";
import { askClaude, parseJsonReply } from "../../integrations/claude.ts";
import { trello } from "../../integrations/trello.ts";
import type { JobRecord } from "../../shared/repository/index.ts";


// How many fields / select options to keep, and the longest label we accept.
const MAX_FIELDS = 40;
const MAX_OPTIONS = 25;
const MAX_LABEL_LEN = 200;

// Navigation timeout and settle time for the dynamic ATS form to render.
const NAV_TIMEOUT_MS = 45000;
const SETTLE_MS = 3500;

// Trello comment cap and error-message truncation.
const COMMENT_CHARS = 15000;
const ERROR_TRUNC = 120;

const profileYaml = readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8");

// Job URLs whose apply form is a plain, no-login ATS page we can scrape.
function scannableFormUrl(url: string): string | null {
  if (/greenhouse\.io\//.test(url)) {
    return url;
  }

  if (/jobs(\.eu)?\.lever\.co\//.test(url)) {
    return url.replace(/\/apply\/?$/, "") + "/apply";
  }

  if (/ashbyhq\.com\//.test(url)) {
    return url.endsWith("/application") ? url : url + "/application";
  }

  return null;
}

interface FormField {
  label: string;
  type: string;
  required: boolean;
  options?: string[];
}

async function extractFields(formUrl: string): Promise<FormField[]> {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
    await page.goto(formUrl, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    await page.waitForTimeout(SETTLE_MS);

    return (await page.evaluate(
      ({ maxFields, maxOptions, maxLabelLen }) => {
        const labelFor = (el: Element): string => {
          const id = el.getAttribute("id");
          if (id) {
            const lab = document.querySelector(`label[for="${id}"]`);
            if (lab?.textContent) {
              return lab.textContent.trim();
            }
          }

          const wrap = el.closest("label");
          if (wrap?.textContent) {
            return wrap.textContent.trim();
          }

          return (
            el.getAttribute("aria-label") ||
            el.getAttribute("placeholder") ||
            el.getAttribute("name") ||
            ""
          ).trim();
        };

        const out: Array<{ label: string; type: string; required: boolean; options?: string[] }> = [];
        const seen = new Set<string>();
        const controls = document.querySelectorAll<HTMLElement>("input, textarea, select");
        for (const el of controls) {
          const tag = el.tagName.toLowerCase();
          const type = tag === "input" ? (el as HTMLInputElement).type : tag;
          if (["hidden", "file", "submit", "button", "search"].includes(type)) {
            continue;
          }

          const label = labelFor(el);
          if (!label || label.length > maxLabelLen || seen.has(label)) {
            continue;
          }

          seen.add(label);
          const required =
            el.hasAttribute("required") || el.getAttribute("aria-required") === "true" || /\*/.test(label);

          let options: string[] | undefined;
          if (tag === "select") {
            options = [...(el as HTMLSelectElement).options].map((o) => o.text.trim()).filter(Boolean).slice(0, maxOptions);
          }

          out.push({ label: label.replace(/\s+/g, " ").replace(/\*/g, "").trim(), type, required, options });
        }

        return out.slice(0, maxFields);
      },
      { maxFields: MAX_FIELDS, maxOptions: MAX_OPTIONS, maxLabelLen: MAX_LABEL_LEN }
    )) as FormField[];
  } finally {
    await browser.close();
  }
}

function buildPrompt(job: JobRecord, fields: FormField[]): string {
  return `You are filling a job-application form for a candidate. For EACH form field, produce the answer the candidate should give, using ONLY facts from the profile. Return ONLY a JSON array.

IRON RULE: never invent facts. If a field cannot be answered from the profile, set "answer" to "" and explain in "note" (e.g. "candidate must decide"). For select fields, the answer MUST be one of the given options (or "" if none fit).

<candidate_profile>
${profileYaml}
</candidate_profile>

<job>
${JSON.stringify({ title: job.title, company: job.company, location: job.location }, null, 1)}
</job>

<form_fields>
${JSON.stringify(fields, null, 1)}
</form_fields>

Return one object per field: [{"label":"...","answer":"...","note":""}]`;
}

// Scans the application form (when it's a scrapeable ATS page), generates an
// answer for every field from the profile, and posts it as a card comment.
// For non-scrapeable forms (LinkedIn/Workday/other) it notes to fill manually.
export async function scanAndCommentForm(job: JobRecord): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId) {
    return;
  }

  const url = String(job.url);
  const formUrl = scannableFormUrl(url);

  let comment: string;
  if (!formUrl) {
    comment = `**Form answers**\nNo auto-scannable form (LinkedIn / Workday / other). Open the posting and fill it manually:\n${url}`;
  } else {
    try {
      const fields = await extractFields(formUrl);
      if (fields.length === 0) {
        comment = `**Form answers**\nCouldn't read fields from the form — fill manually:\n${formUrl}`;
      } else {
        const answers = parseJsonReply(
          askClaude(buildPrompt(job, fields), config.llm.packageModel)
        ) as Array<{ label: string; answer: string; note?: string }>;
        const lines = answers.map((a) => {
          const note = a.note ? ` _(${a.note})_` : "";
          return `- **${a.label}:** ${a.answer || "—"}${note}`;
        });
        comment = [`**Form answers** (${fields.length} fields, auto-drafted — review before submitting)`, "", ...lines].join(
          "\n"
        );
      }
    } catch (e) {
      comment = `**Form answers**\nForm scan failed (${(e as Error).message.slice(0, ERROR_TRUNC)}) — fill manually:\n${formUrl}`;
    }
  }

  await trello(`/cards/${cardId}/actions/comments`, "POST", { text: comment.slice(0, COMMENT_CHARS) });
}
