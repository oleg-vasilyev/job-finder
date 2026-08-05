import { chromium } from "playwright-core";
import type { FormField } from "#application/domain/form-fields.ts";


// How many fields / select options to keep, and the longest label we accept.
const MAX_FIELDS = 40;
const MAX_OPTIONS = 25;
const MAX_LABEL_LEN = 200;

// Navigation timeout and settle time for the dynamic ATS form to render.
const NAV_TIMEOUT_MS = 45000;
const SETTLE_MS = 3500;

export async function extractFormFields(formUrl: string): Promise<FormField[]> {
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
