import { db, insertJob } from "./shared/db.ts";
import { fetchJobByUrl } from "./features/ingest/fetch-job.ts";
import { scoreOne } from "./features/scoring/score.ts";
import { syncBoard } from "./features/board/board.ts";
import { loadEnv } from "./shared/env.ts";
import { trello, listIdByName } from "./integrations/trello.ts";
import { COLUMNS } from "./shared/columns.ts";
import { makePackage, presentForApproval } from "./features/application/package.ts";
import { checkMail } from "./features/mail/mailmon.ts";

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

// Replace a message's text and drop its inline buttons (so they can't be re-clicked).
async function finalizeMessage(chatId: number, messageId: number, text: string): Promise<void> {
  await tg("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: text.slice(0, 4000),
    disable_web_page_preview: true,
  });
}

type Callback = {
  id: string;
  data?: string;
  message?: { message_id: number; chat: { id: number }; text?: string };
};

// While set, the next text message from the user is the cancellation reason for this job.
let pendingCancel: number | null = null;

async function moveCard(job: Record<string, unknown>, column: string): Promise<void> {
  if (job.trello_card_id) {
    await trello(`/cards/${job.trello_card_id}`, "PUT", { idList: await listIdByName(column) });
  }
}

async function handleCallback(cb: Callback): Promise<void> {
  const [action, idStr] = (cb.data ?? "").split(":");
  const jobId = Number(idStr);
  const msg = cb.message;
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
  if (!job) {
    await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Job not found" });
    return;
  }
  const label = `${job.title} — ${job.company}`;

  try {
    if (action === "approve") {
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Approving…" });
      if (msg) await finalizeMessage(msg.chat.id, msg.message_id, `✅ Approved: ${label}\nPreparing the package…`);
      await moveCard(job, COLUMNS.readyToApprove);
      await presentForApproval(job); // builds package (if needed), scans form, sends the approval card
    } else if (action === "decline") {
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Declined" });
      await moveCard(job, COLUMNS.rejected);
      db.prepare("UPDATE jobs SET status = 'skipped' WHERE id = ?").run(jobId);
      if (msg) await finalizeMessage(msg.chat.id, msg.message_id, `🚫 Declined: ${label}`);
    } else if (action === "done") {
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Marked as applied" });
      await moveCard(job, COLUMNS.applied);
      db.prepare("UPDATE jobs SET status = 'applied', applied_at = datetime('now') WHERE id = ?").run(jobId);
      if (msg) await finalizeMessage(msg.chat.id, msg.message_id, `✅ Applied: ${label}`);
    } else if (action === "cancel") {
      pendingCancel = jobId;
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Send the reason" });
      if (msg) await finalizeMessage(msg.chat.id, msg.message_id, `🚫 Cancelling: ${label}`);
      await reply(`Why are you cancelling "${label}"? Send the reason in one message.`);
    }
  } catch (e) {
    await reply(`Error: ${(e as Error).message.slice(0, 300)}`);
  }
}

// Manually add a job by URL: fetch the description, score it, put it on the
// board, then run the full approval flow. Score doesn't gate — a manual add is intent.
async function addByUrl(url: string): Promise<void> {
  const existing = db
    .prepare("SELECT id, title, company, status FROM jobs WHERE url = ? OR url LIKE ?")
    .get(url, `${url}%`) as Record<string, unknown> | undefined;
  if (existing) {
    await reply(`Already in the pipeline: #${existing.id} ${existing.title} — ${existing.company} (status: ${existing.status})`);
    return;
  }

  await reply("Fetching the job description…");
  const job = await fetchJobByUrl(url);
  if (!job.title) {
    await reply("Couldn't parse the page — send a direct link to the job posting.");
    return;
  }
  if (!insertJob(job)) {
    await reply(`Looks like this job is already tracked: ${job.title} — ${job.company}`);
    return;
  }

  const row = db.prepare("SELECT id FROM jobs WHERE url = ? ORDER BY id DESC LIMIT 1").get(job.url) as
    | { id: number }
    | undefined;
  if (!row) {
    await reply("Inserted but not found in the DB — odd, check the logs.");
    return;
  }

  await reply(`Found: ${job.title} — ${job.company}${job.location ? ` (${job.location})` : ""}. Scoring…`);
  const verdict = await scoreOne(row.id);
  if (verdict) {
    const flags = verdict.red_flags?.length ? `\nRed flags: ${verdict.red_flags.join(", ")}` : "";
    await reply(`Score ${verdict.score}. ${verdict.summary ?? ""}${flags}\n\nBuilding the package…`);
  }

  db.prepare("UPDATE jobs SET status = 'scored' WHERE id = ?").run(row.id);
  await syncBoard();
  const jobRow = db.prepare("SELECT * FROM jobs WHERE id = ?").get(row.id) as Record<string, unknown>;
  await presentForApproval(jobRow);
}

// /review — send every card currently in the Review column, each with Approve/Decline.
async function sendReview(): Promise<void> {
  const listId = await listIdByName(COLUMNS.review);
  const cards = (await trello(`/lists/${listId}/cards?fields=id`)) as Array<{ id: string }>;
  if (cards.length === 0) {
    await reply(`"${COLUMNS.review}" is empty.`);
    return;
  }
  const cardIds = new Set(cards.map((c) => c.id));
  const jobs = (
    db
      .prepare("SELECT id, title, company, location, score, score_json, url, trello_card_id FROM jobs WHERE trello_card_id IS NOT NULL ORDER BY score DESC")
      .all() as Array<Record<string, unknown>>
  ).filter((j) => cardIds.has(String(j.trello_card_id)));

  await reply(`${jobs.length} card(s) in "${COLUMNS.review}":`);
  for (const job of jobs) {
    const meta = JSON.parse(String(job.score_json ?? "{}"));
    const text = `[${job.score}] ${job.title} — ${job.company}${job.location ? `\n📍 ${job.location}` : ""}\n${meta.summary ?? ""}`;
    await tg("sendMessage", {
      chat_id: env.TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "🔗 Job", url: job.url },
            { text: "✅ Approve", callback_data: `approve:${job.id}` },
            { text: "🚫 Decline", callback_data: `decline:${job.id}` },
          ],
        ],
      },
    });
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function handleText(text: string): Promise<void> {
  const t = text.trim();

  // A pending cancellation is waiting for its reason.
  if (pendingCancel !== null && !t.startsWith("/")) {
    const jobId = pendingCancel;
    pendingCancel = null;
    const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
    if (!job) {
      await reply(`Job #${jobId} not found.`);
      return;
    }
    if (job.trello_card_id) {
      await trello(`/cards/${job.trello_card_id}/actions/comments`, "POST", { text: `**Cancelled** — ${t}` });
      await moveCard(job, COLUMNS.rejected);
    }
    db.prepare("UPDATE jobs SET status = 'skipped' WHERE id = ?").run(jobId);
    await reply(`Cancelled ${job.title} — ${job.company}. Reason saved to the card.`);
    return;
  }

  if (/^\/?add\s+https?:\/\/\S+/i.test(t) || /^https?:\/\/\S+$/i.test(t)) {
    const url = t.match(/https?:\/\/\S+/)![0];
    try {
      await addByUrl(url);
    } catch (e) {
      await reply(`Failed: ${(e as Error).message.slice(0, 300)}`);
    }
  } else if (t === "/review" || t === "review") {
    try {
      await sendReview();
    } catch (e) {
      await reply(`Failed: ${(e as Error).message.slice(0, 300)}`);
    }
  } else if (t === "/help" || t === "help" || t === "/start") {
    await reply(
      [
        "Commands:",
        "/add <url> — add a job manually (or just send a link)",
        "/review — show cards awaiting review, with Approve / Decline buttons",
        "/help — this message",
        "",
        "Approve → builds the package and sends it here to apply.",
        "On the approval card: ✅ Applied, or 🚫 Cancel (I'll ask for a reason).",
      ].join("\n")
    );
  }
}

// Watches "Ready to approve": when a card is dragged there by hand, run the
// approval flow (build a package if there is none, scan the form, send the card).
async function checkApprovalColumn(): Promise<void> {
  const listId = await listIdByName(COLUMNS.readyToApprove);
  const cards = (await trello(`/lists/${listId}/cards?fields=id`)) as Array<{ id: string }>;
  const cardIds = cards.map((c) => c.id);

  for (const card of cards) {
    const job = db
      .prepare("SELECT * FROM jobs WHERE trello_card_id = ? AND approval_notified_at IS NULL")
      .get(card.id) as Record<string, unknown> | undefined;
    if (!job) continue;
    try {
      await reply(`Dragged into "${COLUMNS.readyToApprove}": ${job.title} — ${job.company}. Preparing…`);
      await presentForApproval(job);
    } catch (e) {
      await reply(`Couldn't prepare #${job.id}: ${(e as Error).message.slice(0, 300)}`);
    }
  }

  // Card moved out of the column — clear the flag so dragging it back fires again.
  if (cardIds.length > 0) {
    const placeholders = cardIds.map(() => "?").join(",");
    db.prepare(
      `UPDATE jobs SET approval_notified_at = NULL
       WHERE approval_notified_at IS NOT NULL AND trello_card_id IS NOT NULL
         AND trello_card_id NOT IN (${placeholders})`
    ).run(...cardIds);
  } else {
    db.prepare("UPDATE jobs SET approval_notified_at = NULL WHERE approval_notified_at IS NOT NULL").run();
  }
}

async function registerCommands(): Promise<void> {
  await tg("setMyCommands", {
    commands: [
      { command: "add", description: "Add a job by URL" },
      { command: "review", description: "Cards awaiting review (Approve / Decline)" },
      { command: "help", description: "Show commands" },
    ],
  });
}

let lastBoardCheck = 0;
const BOARD_INTERVAL = 60 * 1000;
let lastMailCheck = 0;
const MAIL_INTERVAL = 20 * 60 * 1000;

console.log("telegram-listener: started");
await registerCommands();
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
