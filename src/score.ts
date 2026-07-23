import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { db } from "./db.ts";
import { config } from "./config.ts";
import { rootDir } from "./lib/env.ts";
import { askClaude, parseJsonReply } from "./lib/llm.ts";

interface ScoreResult {
  id: number;
  score: number;
  role_type: "ic" | "em";
  matched: string[];
  gaps: string[];
  red_flags: string[];
  summary: string;
}

const profileYaml = readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8");

export function buildPrompt(jobs: Array<Record<string, unknown>>): string {
  return `Ты — скоринговый движок системы автопоиска работы. Оцени каждую вакансию против профиля кандидата и верни ТОЛЬКО JSON-массив, без markdown и пояснений.

<профиль_кандидата>
${profileYaml}
</профиль_кандидата>

<вакансии>
${JSON.stringify(jobs, null, 1)}
</вакансии>

ГЛАВНЫЙ ПРИНЦИП: если у вакансии есть хотя бы один ЖЁСТКИЙ ДИЛБРЕЙКЕР — балл ОБЯЗАН быть ≤ 35, и дилбрейкер попадает в red_flags. Кандидат физически не может/не будет подаваться на такие. Недопустимо ставить 60 и одновременно писать в summary, что роль недоступна — это худшая ошибка: тогда мусор прилетает кандидату. Дилбрейкер перевешивает любой матч по стеку.

ЖЁСТКИЕ ДИЛБРЕЙКЕРЫ (любой → балл ≤ 35):
1. Компания находится в России или Беларуси → 0.
2. React / Vue / Svelte / Next / любой не-Angular фреймворк указан как обязательный основной стек или must-have ("strong proficiency in React", "hands-on React required", "React Native"). Angular-роль, где React лишь "плюс" — это НЕ дилбрейкер.
3. Локация: роль требует on-site или hybrid вне Грузии, ЛИБО локация вне Грузии и в описании НЕ сказано явно, что роль remote и открыта кандидатам из Грузии. (Примеры-дилбрейкеры: "UK — London — in office", "Singapore", "Sydney", "Madrid" без пометки remote.) Роль проходит ТОЛЬКО если: офис в Грузии, ИЛИ явно "remote" без привязки к стране/региону.
4. Remote с привязкой к резиденции/часовому поясу, куда Грузия не входит: "must reside in US/LATAM/EU", "candidates must be based in Chile/Argentina/Peru/Colombia", "US timezone required", требование гражданства или права на работу в конкретной стране (EU/US/UK work authorization).
5. Текст вакансии написан преимущественно на языке, которым кандидат не владеет (португальский, польский, немецкий, французский, итальянский) → компания нанимает локально под этот язык. ИСКЛЮЧЕНИЕ: английский и русский — рабочие; испанский сам по себе не дилбрейкер, если роль "100% remoto" без привязки к стране.
6. Мусор/спам: тайтл вроде "angular" без нормального описания, бессмысленный текст, вакансия-заглушка.
7. Требование C1/C2 английского как жёсткого условия (у кандидата честный B2).

ШКАЛА для вакансий БЕЗ дилбрейкеров:
- Целевые роли: Senior/Lead Angular, Frontend Lead/Tech Lead (Angular/TypeScript). Framework-agnostic frontend-роли подходят. Engineering Manager (frontend/JS) — вторичная цель, role_type = "em".
- Бонусы (поднимают балл): офис в Тбилиси/Грузии; Angular в требованиях; fintech/банкинг/wealth-домен; player-coach роль (лид, который пишет код); зарплата на уровне или выше цели.
- Уровень ниже senior (middle/junior) → максимум 50.
- Зарплата не указана — не штрафовать. Зарплата ниже floor — red_flag и снижение.

ОСОБЫЕ СЛУЧАИ:
- Пустое/короткое описание: если тайтл/компания/локация не выдают дилбрейкер — скорь осторожно (не выше 70), в summary отметь, что описание неполное. НЕ ставь высокий балл вслепую.
- Локация в тайтле/компании уже выдаёт дилбрейкер (напр. "(Peru)", "Sofia City") — применяй правило 3/4 даже при коротком описании.

Формат ответа — строго JSON-массив, по одному объекту на вакансию:
[{"id": <int>, "score": <0-100>, "role_type": "ic"|"em", "matched": ["..."], "gaps": ["..."], "red_flags": ["..."], "summary": "одно предложение по-русски: что за роль и почему такой балл"}]`;
}

export async function scoreNew(): Promise<{ scored: number; archived: number }> {
  const rows = db
    .prepare(
      "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE status = 'new'"
    )
    .all() as Array<Record<string, unknown>>;
  return scoreJobs(rows);
}

export async function scoreOne(jobId: number): Promise<ScoreResult | null> {
  const row = db
    .prepare(
      "SELECT id, title, company, location, salary, tags, description FROM jobs WHERE id = ?"
    )
    .get(jobId) as Record<string, unknown> | undefined;
  if (!row) return null;
  await scoreJobs([row]);
  const scored = db.prepare("SELECT score_json FROM jobs WHERE id = ?").get(jobId) as
    | { score_json: string }
    | undefined;
  return scored?.score_json ? (JSON.parse(scored.score_json) as ScoreResult) : null;
}

async function scoreJobs(
  rows: Array<Record<string, unknown>>
): Promise<{ scored: number; archived: number }> {
  const update = db.prepare(
    "UPDATE jobs SET score = ?, score_json = ?, status = ? WHERE id = ?"
  );

  let scored = 0;
  let archived = 0;
  for (let i = 0; i < rows.length; i += config.llm.scoreBatchSize) {
    const batch = rows.slice(i, i + config.llm.scoreBatchSize).map((r) => ({
      id: r.id,
      title: r.title,
      company: r.company,
      location: r.location,
      salary: r.salary,
      tags: r.tags,
      description: String(r.description ?? "").slice(0, 2500),
    }));
    try {
      const reply = askClaude(buildPrompt(batch));
      const results = parseJsonReply(reply) as ScoreResult[];
      for (const res of results) {
        if (typeof res.id !== "number" || typeof res.score !== "number") continue;
        const status = res.score >= config.thresholds.review ? "scored" : "archived";
        update.run(res.score, JSON.stringify(res), status, res.id);
        if (status === "scored") scored++;
        else archived++;
      }
      console.log(`score: batch ${i / config.llm.scoreBatchSize + 1} done (${results.length} jobs)`);
    } catch (e) {
      console.error(`score: batch at offset ${i} failed — ${(e as Error).message}`);
    }
  }
  console.log(`score: ${scored} interesting (>=${config.thresholds.review}), ${archived} archived`);
  return { scored, archived };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await scoreNew();
}
