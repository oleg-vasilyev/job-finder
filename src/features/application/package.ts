import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { db } from "../../shared/db.ts";
import { config } from "../../shared/config.ts";
import { rootDir } from "../../shared/env.ts";
import { askClaude, parseJsonReply } from "../../integrations/claude.ts";
import { renderCvHtml, loadProfile, type Tailoring } from "./cv-html.ts";
import { htmlToPdf } from "../../integrations/chrome-pdf.ts";
import { trello, trelloAttachFile, listIdByName } from "../../integrations/trello.ts";
import { COLUMNS } from "../../shared/columns.ts";
import { scanAndCommentForm } from "./formscan.ts";
import { sendTelegram } from "../../integrations/telegram.ts";
import { createLogger } from "../../shared/logger.ts";


const log = createLogger("package");

// How much of the job description to hand to the tailoring prompt.
const PACKAGE_DESC_CHARS = 6000;

// Max length of a slug derived from a company / candidate name.
const SLUG_MAX = 40;

// Trello caps a comment at ~16k chars; stay safely under it.
const COMMENT_CHARS = 15000;

const profileYaml = readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8");

function buildPrompt(job: Record<string, unknown>): string {
  return `You prepare a job-application package for a candidate. Return ONLY a JSON object, no markdown.

IRON RULE: use only facts from the profile. Never invent anything — not technologies, not numbers, not responsibilities. You may rephrase, re-emphasise, reorder, and omit what is irrelevant.

<candidate_profile>
${profileYaml}
</candidate_profile>

<job>
${JSON.stringify(
    {
      title: job.title,
      company: job.company,
      location: job.location,
      description: String(job.description ?? "").slice(0, PACKAGE_DESC_CHARS),
      score_analysis: job.score_json,
    },
    null,
    1
  )}
</job>

Task:
1. Choose positioning by role type: individual contributor (use profile.positioning.ic) or engineering manager (profile.positioning.eng_manager).
2. CV: headline, summary (3-4 lines tuned to the job), skills (profile skill groups, reordered to the requirements; irrelevant groups may be dropped), experience (ALL jobs from the profile; rephrase bullets to emphasise what is relevant to this role; keep company/title/period as in the profile).
   - ALL CV text strictly in the target 'language'. Translate any non-English wording from the profile (periods like "2022 — Present"; "with honours"; place names in Latin script).
   - Do NOT mention the target company anywhere in the CV — the company tie lives only in the cover letter. Tune the summary to the role requirements, without naming the employer.
3. cover_letter: 120-180 words, specific to THIS company and role, no filler or clichés, confident but not pompous. In the job's language (usually en).
4. form_answers: answers to common form questions (why_us, salary_expectation, notice_period, work_authorization, location) — use profile.form_defaults; include any [DRAFT]-marked fields as-is, keeping the marker.
5. language: "en" or the job's language.

Format:
{"language":"en","headline":"...","summary":"...","skills":{"core":[...],"architecture":[...],"testing":[...],"management":[...]},"experience":[{"company":"...","title":"...","period":"...","bullets":["..."],"stack":"..."}],"cover_letter":"...","form_answers":{"why_us":"...","salary_expectation":"...","notice_period":"...","work_authorization":"...","location":"..."}}`;
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, SLUG_MAX) || "company";

// Builds the tailored CV + cover letter + form answers, writes them to disk,
// and attaches them to the Trello card (moving it to "Ready to approve").
// Does NOT notify — presentForApproval owns the Telegram side.
export async function makePackage(job: Record<string, unknown>): Promise<string> {
  log.info(`generating for #${job.id} ${job.title} — ${job.company}`);
  const profile = loadProfile();
  const reply = askClaude(buildPrompt(job), config.llm.packageModel);
  const t = parseJsonReply(reply) as Tailoring;

  const dir = resolve(rootDir, config.packages.outDir, `${job.id}-${slug(String(job.company))}`);
  mkdirSync(dir, { recursive: true });

  writeFileSync(resolve(dir, "tailoring.json"), JSON.stringify(t, null, 2), "utf8");
  writeFileSync(resolve(dir, "cover_letter.md"), t.cover_letter, "utf8");
  writeFileSync(
    resolve(dir, "form_answers.md"),
    Object.entries(t.form_answers)
      .map(([k, v]) => `**${k}**: ${v}`)
      .join("\n\n"),
    "utf8"
  );

  const nameSlug = slug(String(profile.identity?.name ?? "candidate"));
  const htmlPath = resolve(dir, "cv.html");
  const pdfPath = resolve(dir, `${nameSlug}_CV_${slug(String(job.company))}.pdf`);
  writeFileSync(htmlPath, renderCvHtml(profile, t), "utf8");
  htmlToPdf(htmlPath, pdfPath);

  db.prepare("UPDATE jobs SET package_dir = ? WHERE id = ?").run(dir, job.id);
  await attachPackageToCard({ ...job, package_dir: dir });

  log.info(`done → ${dir}`);
  return dir;
}

// The full "put this job in front of me for approval" flow, used by the radar,
// the /review approve button, and the manual drag watcher:
//   ensure a package exists → scan the apply form → send the Telegram card.
export async function presentForApproval(job: Record<string, unknown>): Promise<void> {
  if (!job.package_dir) {
    await makePackage(job);
    job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(job.id) as Record<string, unknown>;
  }

  await scanAndCommentForm(job);
  await sendApprovalCard(job);
  db.prepare("UPDATE jobs SET approval_notified_at = datetime('now') WHERE id = ?").run(job.id);
}

// Prefix that marks the bot's auto-generated package comment. Used both to
// write the comment and to find/delete a previous one (dedup on re-attach).
export const PACKAGE_COMMENT_PREFIX = "**Application package ready**";

// Attaches an already-built package to the card: PDF, a comment with the cover
// letter and form answers, and a move into "Ready to approve".
export async function attachPackageToCard(job: Record<string, unknown>): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId || !job.package_dir) {
    return;
  }

  const dir = String(job.package_dir);
  const t = JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")) as Tailoring;
  const pdfName = readdirSync(dir).find((f) => f.endsWith(".pdf"));
  if (!pdfName) {
    throw new Error(`no PDF in ${dir}`);
  }

  const attachments = (await trello(`/cards/${cardId}/attachments`)) as Array<{
    id: string;
    name: string;
  }>;
  for (const a of attachments) {
    if (a.name.endsWith(".pdf")) {
      await trello(`/cards/${cardId}/attachments/${a.id}`, "DELETE");
    }
  }
  await trelloAttachFile(cardId, resolve(dir, pdfName), "application/pdf");

  const comment = [
    `${PACKAGE_COMMENT_PREFIX} (auto-generated)`,
    "",
    "**Cover letter:**",
    t.cover_letter,
    "",
    "**Form answers:**",
    ...Object.entries(t.form_answers).map(([k, v]) => `- **${k}**: ${v}`),
  ].join("\n");

  const actions = (await trello(`/cards/${cardId}/actions`)) as Array<{
    id: string;
    type: string;
    data: { text?: string };
  }>;
  for (const a of actions) {
    if (a.type === "commentCard" && a.data.text?.startsWith(PACKAGE_COMMENT_PREFIX)) {
      await trello(`/actions/${a.id}`, "DELETE");
    }
  }

  await trello(`/cards/${cardId}/actions/comments`, "POST", { text: comment.slice(0, COMMENT_CHARS) });
  await trello(`/cards/${cardId}`, "PUT", { idList: await listIdByName(COLUMNS.readyToApprove) });
}

// Sends the Telegram approval card for a job that's ready to approve.
async function sendApprovalCard(job: Record<string, unknown>): Promise<void> {
  if (!job.trello_card_id) {
    return;
  }

  const card = (await trello(`/cards/${job.trello_card_id}`, "GET")) as { shortUrl: string };
  await sendTelegram(
    `Ready to approve: [${job.score}] ${job.title} — ${job.company}\nCV, cover letter and form answers are on the card. Apply, then mark it here.`,
    {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "🔗 Job", url: job.url },
            { text: "📋 Trello card", url: card.shortUrl },
          ],
          [
            { text: "✅ Applied", callback_data: `done:${job.id}` },
            { text: "🚫 Cancel", callback_data: `cancel:${job.id}` },
          ],
        ],
      },
    }
  );
}

export async function makePackages(): Promise<number> {
  const rows = db
    .prepare(
      "SELECT * FROM jobs WHERE status = 'on_board' AND score >= ? AND package_dir IS NULL ORDER BY score DESC"
    )
    .all(config.thresholds.prepare) as Array<Record<string, unknown>>;

  let made = 0;
  for (const job of rows) {
    try {
      await presentForApproval(job);
      made++;
    } catch (e) {
      log.error(`#${job.id} failed — ${(e as Error).message}`);
    }
  }

  return made;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (arg) {
    const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(Number(arg)) as
      | Record<string, unknown>
      | undefined;
    if (!job) {
      throw new Error(`job #${arg} not found`);
    }

    await makePackage(job);
  } else {
    await makePackages();
  }
}
