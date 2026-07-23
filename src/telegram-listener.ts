import { db, insertJob } from "./db.ts";
import { fetchJobByUrl } from "./lib/fetch-job.ts";
import { scoreOne } from "./score.ts";
import { syncBoard } from "./board.ts";
import { loadEnv } from "./lib/env.ts";
import { trello, listIdByName } from "./lib/trello.ts";
import { makePackage, notifyPackageReady } from "./package.ts";
import { checkMail } from "./mailmon.ts";
import { submitApplication } from "./submit.ts";
import { sendTelegramPhoto } from "./notify.ts";

const env = loadEnv();
const TG = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;

async function tg(method: string, payload: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${TG}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(65000),
  });
  return res.json();
}

const reply = (text: string) =>
  tg("sendMessage", { chat_id: env.TELEGRAM_CHAT_ID, text: text.slice(0, 4000), disable_web_page_preview: true });

async function moveJob(jobId: number, listName: string, newStatus: string): Promise<string> {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
  if (!job) return `Вакансия #${jobId} не найдена`;
  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(listName) });
  }
  db.prepare("UPDATE jobs SET status = ?, applied_at = CASE WHEN ? = 'applied' THEN datetime('now') ELSE applied_at END WHERE id = ?").run(
    newStatus,
    newStatus,
    jobId
  );
  return `${job.title} — ${job.company}: → ${listName}`;
}

async function runSubmit(jobId: number, dryRun: boolean): Promise<void> {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
  if (!job) {
    await reply(`Вакансия #${jobId} не найдена`);
    return;
  }
  await reply(`${dryRun ? "Пробное заполнение" : "Заполняю и подаю"}: ${job.title} — ${job.company}…`);
  try {
    const res = await submitApplication(job, { dryRun });
    const notes = res.notes.length > 0 ? `\n${res.notes.join("\n")}` : "";
    if (res.status === "submitted") {
      await moveJob(jobId, "Отправлено", "applied");
      await sendTelegramPhoto(res.screenshotPath, `✅ Заявка отправлена: ${job.title} — ${job.company}${notes}`);
    } else if (res.status === "filled_dry") {
      await sendTelegramPhoto(res.screenshotPath, `Пробное заполнение (НЕ отправлено): ${job.title}${notes}`);
    } else {
      await sendTelegramPhoto(
        res.screenshotPath,
        `⚠️ Не отправил — нужно твоё участие: ${job.title} — ${job.company}${notes}\n${job.url}`
      );
    }
  } catch (e) {
    await reply(`Не вышло: ${(e as Error).message.slice(0, 300)}`);
  }
}

async function handleCallback(cb: { id: string; data?: string }): Promise<void> {
  const [action, idStr] = (cb.data ?? "").split(":");
  const jobId = Number(idStr);
  let note = "Ок";
  try {
    if (action === "done") note = await moveJob(jobId, "Отправлено", "applied");
    else if (action === "skip") note = await moveJob(jobId, "Отказ / Архив", "skipped");
    else if (action === "submit") {
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Запускаю подачу…" });
      await runSubmit(jobId, false);
      return;
    } else if (action === "pkg") {
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Собираю пакет…" });
      const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as
        | Record<string, unknown>
        | undefined;
      if (!job) {
        await reply(`Вакансия #${jobId} не найдена`);
        return;
      }
      await reply(`Готовлю пакет: ${job.title} — ${job.company}, ~1 минута…`);
      try {
        await makePackage(job);
      } catch (e) {
        await reply(`Не вышло: ${(e as Error).message.slice(0, 300)}`);
      }
      return;
    }
  } catch (e) {
    note = `Ошибка: ${(e as Error).message.slice(0, 150)}`;
  }
  await tg("answerCallbackQuery", { callback_query_id: cb.id, text: note.slice(0, 190) });
  await reply(note);
}

// Ручное добавление вакансии по ссылке: тянем описание, скорим, кладём на борду,
// собираем пакет. Балл не блокирует — раз добавил вручную, значит интересно.
async function addByUrl(url: string): Promise<void> {
  const existing = db
    .prepare("SELECT id, title, company, status FROM jobs WHERE url = ? OR url LIKE ?")
    .get(url, `${url}%`) as Record<string, unknown> | undefined;
  if (existing) {
    await reply(
      `Уже в пайплайне: #${existing.id} ${existing.title} — ${existing.company} (статус: ${existing.status})`
    );
    return;
  }

  await reply("Тяну описание вакансии…");
  const job = await fetchJobByUrl(url);
  if (!job.title) {
    await reply("Не смог разобрать страницу — пришли прямую ссылку на вакансию.");
    return;
  }
  if (!insertJob(job)) {
    await reply(`Похоже, такая вакансия уже есть: ${job.title} — ${job.company}`);
    return;
  }

  const row = db.prepare("SELECT id FROM jobs WHERE url = ? ORDER BY id DESC LIMIT 1").get(job.url) as
    | { id: number }
    | undefined;
  if (!row) {
    await reply("Вставил, но не нашёл в базе — странно, посмотри логи.");
    return;
  }

  await reply(`Нашёл: ${job.title} — ${job.company}${job.location ? ` (${job.location})` : ""}. Оцениваю…`);
  const verdict = await scoreOne(row.id);
  if (verdict) {
    const flags = verdict.red_flags?.length ? `\nРед-флаги: ${verdict.red_flags.join(", ")}` : "";
    await reply(`Балл ${verdict.score}. ${verdict.summary ?? ""}${flags}\n\nСобираю пакет…`);
  }

  // На борду кладём независимо от балла — это осознанное добавление, не находка радара.
  db.prepare("UPDATE jobs SET status = 'scored' WHERE id = ?").run(row.id);
  await syncBoard();

  const jobRow = db.prepare("SELECT * FROM jobs WHERE id = ?").get(row.id) as Record<string, unknown>;
  await makePackage(jobRow);
}

async function handleText(text: string): Promise<void> {
  const t = text.trim();
  if (/^(\/)?add\s+https?:\/\/\S+/i.test(t)) {
    const url = t.match(/https?:\/\/\S+/)![0];
    try {
      await addByUrl(url);
    } catch (e) {
      await reply(`Не получилось: ${(e as Error).message.slice(0, 300)}`);
    }
  } else if (/^https?:\/\/\S+$/i.test(t)) {
    // Просто ссылка без команды — тоже добавляем.
    try {
      await addByUrl(t);
    } catch (e) {
      await reply(`Не получилось: ${(e as Error).message.slice(0, 300)}`);
    }
  } else if (t === "/status" || t === "status") {
    const rows = db.prepare("SELECT status, COUNT(*) c FROM jobs GROUP BY status ORDER BY c DESC").all() as Array<{
      status: string;
      c: number;
    }>;
    await reply("Статусы:\n" + rows.map((r) => `${r.status}: ${r.c}`).join("\n"));
  } else if (/^(\/)?pkg\s+\d+$/.test(t)) {
    const jobId = Number(t.match(/\d+/)![0]);
    const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
    if (!job) {
      await reply(`Вакансия #${jobId} не найдена`);
      return;
    }
    await reply(`Готовлю пакет для #${jobId} ${job.title} — ${job.company}, ~1 минута…`);
    try {
      await makePackage(job);
    } catch (e) {
      await reply(`Не получилось: ${(e as Error).message.slice(0, 300)}`);
    }
  } else if (t === "/list" || t === "list") {
    const rows = db
      .prepare(
        "SELECT id, score, title, company, location FROM jobs WHERE status = 'on_board' AND package_dir IS NULL ORDER BY score DESC LIMIT 10"
      )
      .all() as Array<Record<string, unknown>>;
    if (rows.length === 0) {
      await reply("В «Посмотреть» пусто — все карточки уже с пакетами.");
      return;
    }
    const lines = rows.map(
      (r) => `#${r.id} · [${r.score}] ${r.title} — ${r.company}${r.location ? ` (${r.location})` : ""}`
    );
    const buttons = rows.map((r) => [
      { text: `📦 #${r.id} ${String(r.company).slice(0, 22)}`, callback_data: `pkg:${r.id}` },
    ]);
    await tg("sendMessage", {
      chat_id: env.TELEGRAM_CHAT_ID,
      text: `Карточки без пакета (${rows.length}):\n\n${lines.join("\n")}\n\nЖми кнопку — соберу CV и письмо.`,
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: buttons },
    });
  } else if (/^(\/)?dry\s+\d+$/.test(t)) {
    await runSubmit(Number(t.match(/\d+/)![0]), true);
  } else if (/^(\/)?submit\s+\d+$/.test(t)) {
    await runSubmit(Number(t.match(/\d+/)![0]), false);
  } else if (t === "/help" || t === "help") {
    await reply(
      [
        "Команды:",
        "add <ссылка> — добавить вакансию вручную (можно просто прислать ссылку)",
        "list — карточки из «Посмотреть» без пакета, с кнопками «собрать пакет»",
        "status — счётчики по статусам",
        "pkg <id> — собрать пакет заявки для вакансии",
        "dry <id> — пробно заполнить форму (без отправки, пришлю скрин)",
        "submit <id> — заполнить форму и отправить",
        "",
        "Кнопки под пингами: 🚀 Подать / ✅ Отправил / 🚫 Скип",
      ].join("\n")
    );
  }
}

// Следит за колонкой «Готово к апруву»: карточку перетащили туда руками —
// присылаем её в Telegram с кнопками (собрав пакет, если его ещё нет).
async function checkApprovalColumn(): Promise<void> {
  const listId = await listIdByName("Готово к апруву");
  const cards = (await trello(`/lists/${listId}/cards?fields=id`)) as Array<{ id: string }>;
  const cardIds = cards.map((c) => c.id);

  for (const card of cards) {
    const job = db
      .prepare("SELECT * FROM jobs WHERE trello_card_id = ? AND approval_notified_at IS NULL")
      .get(card.id) as Record<string, unknown> | undefined;
    if (!job) continue;

    db.prepare("UPDATE jobs SET approval_notified_at = datetime('now') WHERE id = ?").run(job.id);
    try {
      if (!job.package_dir) {
        await reply(`Перетащил в «Готово к апруву»: ${job.title} — ${job.company}. Пакета нет, собираю…`);
        await makePackage(job);
      } else {
        await notifyPackageReady(job);
      }
    } catch (e) {
      await reply(`Не смог подготовить #${job.id}: ${(e as Error).message.slice(0, 300)}`);
    }
  }

  // Карточку увели из колонки — снимаем отметку, чтобы повторное перетаскивание снова сработало.
  if (cardIds.length > 0) {
    const placeholders = cardIds.map(() => "?").join(",");
    db.prepare(
      `UPDATE jobs SET approval_notified_at = NULL
       WHERE approval_notified_at IS NOT NULL AND trello_card_id IS NOT NULL
         AND trello_card_id NOT IN (${placeholders})`
    ).run(...cardIds);
  } else {
    db.prepare(
      "UPDATE jobs SET approval_notified_at = NULL WHERE approval_notified_at IS NOT NULL"
    ).run();
  }
}

let lastBoardCheck = 0;
const BOARD_INTERVAL = 60 * 1000;
let lastMailCheck = 0;
const MAIL_INTERVAL = 20 * 60 * 1000;

console.log("telegram-listener: started");
let offset = 0;
while (true) {
  try {
    const data = await tg("getUpdates", { timeout: 50, offset, allowed_updates: ["message", "callback_query"] });
    for (const upd of data.result ?? []) {
      offset = upd.update_id + 1;
      if (upd.callback_query) await handleCallback(upd.callback_query);
      else if (upd.message?.text && String(upd.message.chat?.id) === env.TELEGRAM_CHAT_ID) {
        await handleText(upd.message.text);
      }
    }
  } catch (e) {
    console.error(`listener: poll error — ${(e as Error).message}`);
    await new Promise((r) => setTimeout(r, 10000));
  }

  if (Date.now() - lastBoardCheck > BOARD_INTERVAL) {
    lastBoardCheck = Date.now();
    try {
      await checkApprovalColumn();
    } catch (e) {
      console.error(`listener: board check failed — ${(e as Error).message}`);
    }
  }

  if (Date.now() - lastMailCheck > MAIL_INTERVAL) {
    lastMailCheck = Date.now();
    try {
      await checkMail();
    } catch (e) {
      console.error(`listener: mail check failed — ${(e as Error).message}`);
    }
  }
}
