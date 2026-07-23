import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright-core";
import { db } from "./db.ts";
import { loadProfile, type Tailoring } from "./lib/cvhtml.ts";

export type AtsKind = "greenhouse" | "lever";

export function detectAts(url: string): AtsKind | null {
  if (/greenhouse\.io\//.test(url)) return "greenhouse";
  if (/jobs(\.eu)?\.lever\.co\//.test(url)) return "lever";
  return null;
}

export interface SubmitResult {
  status: "submitted" | "filled_dry" | "escalate";
  notes: string[];
  screenshotPath: string;
}

interface Applicant {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  linkedin: string;
  location: string;
  currentCompany: string;
  coverLetter: string;
  pdfPath: string;
}

function buildApplicant(job: Record<string, unknown>): Applicant {
  const profile = loadProfile();
  const dir = String(job.package_dir);
  const t = JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")) as Tailoring;
  const pdfName = readdirSync(dir).find((f) => f.endsWith(".pdf"));
  if (!pdfName) throw new Error("package has no PDF");
  const [firstName, ...rest] = String(profile.identity.name).split(" ");
  return {
    firstName,
    lastName: rest.join(" "),
    fullName: String(profile.identity.name),
    email: String(profile.identity.email),
    phone: String(profile.identity.phone ?? ""),
    linkedin: String(profile.identity.linkedin),
    location: String(profile.identity.location),
    currentCompany: "Godel Technologies Europe",
    coverLetter: t.cover_letter,
    pdfPath: resolve(dir, pdfName),
  };
}

async function fillIfPresent(page: Page, selector: string, value: string, notes: string[]): Promise<void> {
  if (!value) return;
  const el = page.locator(selector).first();
  if ((await el.count()) > 0 && (await el.isVisible().catch(() => false))) {
    await el.fill(value).catch((e) => notes.push(`не заполнил ${selector}: ${e.message.slice(0, 80)}`));
  }
}

async function uploadIfPresent(page: Page, selector: string, filePath: string, notes: string[]): Promise<boolean> {
  const el = page.locator(selector).first();
  if ((await el.count()) > 0) {
    try {
      await el.setInputFiles(filePath);
      return true;
    } catch (e) {
      notes.push(`upload failed: ${(e as Error).message.slice(0, 100)}`);
    }
  }
  return false;
}

async function hasCaptcha(page: Page): Promise<boolean> {
  return (
    (await page
      .locator('iframe[src*="recaptcha"], .g-recaptcha, .h-captcha, iframe[src*="hcaptcha"], iframe[src*="turnstile"]')
      .count()) > 0
  );
}

async function listUnfilledRequired(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      "input[required], textarea[required], select[required], [aria-required='true']"
    )) {
      const type = (el as HTMLInputElement).type;
      if (type === "hidden" || type === "file") continue;
      if (!el.value || el.value.trim() === "") {
        const label =
          (el.labels && el.labels[0]?.textContent?.trim()) ||
          el.getAttribute("aria-label") ||
          el.getAttribute("name") ||
          el.id;
        bad.push(String(label).slice(0, 60));
      }
    }
    return [...new Set(bad)];
  });
}

async function fillGreenhouse(page: Page, a: Applicant, notes: string[]): Promise<void> {
  await fillIfPresent(page, "#first_name, input[name='first_name'], input[aria-label*='First' i]", a.firstName, notes);
  await fillIfPresent(page, "#last_name, input[name='last_name'], input[aria-label*='Last' i]", a.lastName, notes);
  await fillIfPresent(page, "#email, input[name='email'], input[type='email']", a.email, notes);
  await fillIfPresent(page, "#phone, input[name='phone'], input[type='tel']", a.phone, notes);
  await fillIfPresent(page, "input[name*='linkedin' i], input[aria-label*='LinkedIn' i], #question_linkedin", a.linkedin, notes);
  const uploaded = await uploadIfPresent(page, "input[type='file'][name*='resume' i], #resume, input[type='file']", a.pdfPath, notes);
  if (!uploaded) notes.push("не нашёл поле загрузки резюме");
  await page.waitForTimeout(4000);
  await fillIfPresent(page, "#cover_letter_text, textarea[name*='cover' i]", a.coverLetter, notes);
}

async function fillLever(page: Page, a: Applicant, notes: string[]): Promise<void> {
  if (!page.url().includes("/apply")) {
    await page.goto(page.url().replace(/\/?$/, "") + "/apply", { waitUntil: "domcontentloaded" });
  }
  await fillIfPresent(page, "input[name='name']", a.fullName, notes);
  await fillIfPresent(page, "input[name='email']", a.email, notes);
  await fillIfPresent(page, "input[name='phone']", a.phone, notes);
  await fillIfPresent(page, "input[name='org']", a.currentCompany, notes);
  await fillIfPresent(page, "input[name='urls[LinkedIn]']", a.linkedin, notes);
  await fillIfPresent(page, "input[name='location']", a.location, notes);
  await fillIfPresent(page, "textarea[name='comments']", a.coverLetter, notes);
  const uploaded = await uploadIfPresent(page, "input[type='file'][name='resume'], input[type='file']", a.pdfPath, notes);
  if (!uploaded) notes.push("не нашёл поле загрузки резюме");
  await page.waitForTimeout(4000);
}

export async function submitApplication(
  job: Record<string, unknown>,
  opts: { dryRun: boolean }
): Promise<SubmitResult> {
  const ats = detectAts(String(job.url));
  if (!ats) throw new Error("неподдерживаемый ATS — подача вручную");
  if (!job.package_dir) throw new Error("сначала собери пакет (pkg <id>)");

  const a = buildApplicant(job);
  const notes: string[] = [];
  const screenshotPath = resolve(String(job.package_dir), "apply-screenshot.png");

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
    await page.goto(String(job.url), { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(3000);

    if (ats === "greenhouse") await fillGreenhouse(page, a, notes);
    else await fillLever(page, a, notes);

    const captcha = await hasCaptcha(page);
    if (captcha) notes.push("на форме капча — нужна ручная отправка");
    const unfilled = await listUnfilledRequired(page);
    if (unfilled.length > 0) notes.push(`пустые обязательные поля: ${unfilled.join("; ")}`);

    await page.screenshot({ path: screenshotPath, fullPage: true });

    if (opts.dryRun) return { status: "filled_dry", notes, screenshotPath };
    if (captcha || unfilled.length > 0) return { status: "escalate", notes, screenshotPath };

    const submitBtn = page
      .locator("#submit_app, button[type='submit'], input[type='submit']")
      .first();
    await submitBtn.click({ timeout: 10000 });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const bodyText = (await page.textContent("body").catch(() => "")) ?? "";
    const confirmed = /thank|received|application.*(submitted|sent)|подтвержд/i.test(bodyText);
    if (!confirmed) {
      notes.push("после клика не увидел подтверждения — проверь скрин");
      return { status: "escalate", notes, screenshotPath };
    }
    db.prepare("UPDATE jobs SET status = 'applied', applied_at = datetime('now') WHERE id = ?").run(job.id);
    return { status: "submitted", notes, screenshotPath };
  } finally {
    await browser.close();
  }
}
