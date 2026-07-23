import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { db } from "./db.ts";
import { config } from "./config.ts";
import { rootDir } from "./lib/env.ts";
import { askClaude, parseJsonReply } from "./lib/llm.ts";
import { renderCvHtml, loadProfile, type Tailoring } from "./lib/cvhtml.ts";
import { htmlToPdf } from "./lib/pdf.ts";
import { trello, trelloAttachFile, listIdByName } from "./lib/trello.ts";
import { detectAts } from "./submit.ts";
import { sendTelegram } from "./notify.ts";

const profileYaml = readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8");

function buildPrompt(job: Record<string, unknown>): string {
  return `Ты готовишь пакет заявки на вакансию для кандидата. Верни ТОЛЬКО JSON-объект, без markdown.

ЖЕЛЕЗНОЕ ПРАВИЛО: используй только факты из профиля. Ничего не выдумывай — ни технологий, ни цифр, ни обязанностей. Можно переформулировать, менять акценты и порядок, опускать нерелевантное.

<профиль_кандидата>
${profileYaml}
</профиль_кандидата>

<вакансия>
${JSON.stringify(
    {
      title: job.title,
      company: job.company,
      location: job.location,
      description: String(job.description ?? "").slice(0, 6000),
      score_analysis: job.score_json,
    },
    null,
    1
  )}
</вакансия>

Задача:
1. Выбери позиционирование: IC (Angular-инженер) или EM — по типу роли.
2. CV: headline, summary (3-4 строки под вакансию), skills (группы из профиля, переупорядочь под требования, нерелевантные группы можно опустить), experience (все места работы из профиля, буллеты переформулируй с акцентом на релевантное этой вакансии; company/title/period — как в профиле).
   - ВЕСЬ текст CV строго на языке language: русские формулировки из профиля переведи (периоды: "2022 — Present", не "наст."; "with honours (red diploma)", не "диплом с отличием"; "EPAM internal course"; названия городов латиницей).
   - Название целевой компании в CV НЕ упоминай — привязка к компании живёт только в cover letter. Summary затачивай под требования роли, без имени работодателя.
3. cover_letter: 120-180 слов, конкретно про эту компанию и роль, без воды и клише, тон уверенный но не пафосный. На языке вакансии (обычно en).
4. form_answers: ответы на типовые вопросы форм (why_us, salary_expectation, notice_period, work_authorization, location) — используй form_defaults из профиля; поля с пометкой [ЧЕРНОВИК] включи как есть, с этой пометкой.
5. language: "en" или "ru" — язык описания вакансии.

Формат:
{"language":"en","headline":"...","summary":"...","skills":{"core":[...],"architecture":[...],"testing":[...],"management":[...]},"experience":[{"company":"...","title":"...","period":"...","bullets":["..."],"stack":"..."}],"cover_letter":"...","form_answers":{"why_us":"...","salary_expectation":"...","notice_period":"...","work_authorization":"...","location":"..."}}`;
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "company";

export async function makePackage(job: Record<string, unknown>): Promise<string> {
  console.log(`package: generating for #${job.id} ${job.title} — ${job.company}`);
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

  const htmlPath = resolve(dir, "cv.html");
  const pdfPath = resolve(dir, `Aleh_Vasilyeu_CV_${slug(String(job.company))}.pdf`);
  writeFileSync(htmlPath, renderCvHtml(loadProfile(), t), "utf8");
  htmlToPdf(htmlPath, pdfPath);

  db.prepare("UPDATE jobs SET package_dir = ? WHERE id = ?").run(dir, job.id);
  await attachPackageToCard({ ...job, package_dir: dir });
  console.log(`package: done → ${dir}`);
  await notifyPackageReady(job);
  return dir;
}

// Прикрепляет уже собранный пакет к карточке: PDF, комментарий с письмом и
// ответами формы, перенос в «Готово к апруву».
export async function attachPackageToCard(job: Record<string, unknown>): Promise<void> {
  const cardId = String(job.trello_card_id ?? "");
  if (!cardId || !job.package_dir) return;
  const dir = String(job.package_dir);
  const t = JSON.parse(readFileSync(resolve(dir, "tailoring.json"), "utf8")) as Tailoring;
  const pdfName = readdirSync(dir).find((f) => f.endsWith(".pdf"));
  if (!pdfName) throw new Error(`no PDF in ${dir}`);

  const attachments = (await trello(`/cards/${cardId}/attachments`)) as Array<{
    id: string;
    name: string;
  }>;
  for (const a of attachments) {
    if (a.name.endsWith(".pdf")) await trello(`/cards/${cardId}/attachments/${a.id}`, "DELETE");
  }
  await trelloAttachFile(cardId, resolve(dir, pdfName), "application/pdf");

  const comment = [
    "**Пакет заявки готов** (сгенерирован автоматически)",
    "",
    "**Cover letter:**",
    t.cover_letter,
    "",
    "**Ответы для формы:**",
    ...Object.entries(t.form_answers).map(([k, v]) => `- **${k}**: ${v}`),
  ].join("\n");
  const actions = (await trello(`/cards/${cardId}/actions`)) as Array<{
    id: string;
    type: string;
    data: { text?: string };
  }>;
  for (const a of actions) {
    if (a.type === "commentCard" && a.data.text?.startsWith("**Пакет заявки готов**")) {
      await trello(`/actions/${a.id}`, "DELETE");
    }
  }
  await trello(`/cards/${cardId}/actions/comments`, "POST", { text: comment.slice(0, 15000) });
  await trello(`/cards/${cardId}`, "PUT", { idList: await listIdByName("Готово к апруву") });
}

export async function notifyPackageReady(job: Record<string, unknown>): Promise<void> {
  if (!job.trello_card_id) return;
  db.prepare("UPDATE jobs SET approval_notified_at = datetime('now') WHERE id = ?").run(job.id);
  const card = (await trello(`/cards/${job.trello_card_id}`, "GET")) as { shortUrl: string };
  const autoSubmitable = detectAts(String(job.url)) !== null;
  const actionRow = autoSubmitable
    ? [
        { text: "🚀 Подать", callback_data: `submit:${job.id}` },
        { text: "✅ Отправил сам", callback_data: `done:${job.id}` },
        { text: "🚫 Скип", callback_data: `skip:${job.id}` },
      ]
    : [
        { text: "✅ Отправил", callback_data: `done:${job.id}` },
        { text: "🚫 Скип", callback_data: `skip:${job.id}` },
      ];
  await sendTelegram(
    `Пакет заявки готов: [${job.score}] ${job.title} — ${job.company}\nПроверь CV и письмо на карточке${autoSubmitable ? ", могу подать сам — жми «Подать»" : ", подай заявку и отметь кнопкой"}.`,
    {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "🔗 Вакансия", url: job.url },
            { text: "📋 Карточка", url: card.shortUrl },
          ],
          actionRow,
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
      await makePackage(job);
      made++;
    } catch (e) {
      console.error(`package: #${job.id} failed — ${(e as Error).message}`);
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
    if (!job) throw new Error(`job #${arg} not found`);
    await makePackage(job);
  } else {
    await makePackages();
  }
}
