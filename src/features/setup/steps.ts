import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { rootDir } from "../../shared/env.ts";
import { COLUMN_ORDER } from "../../shared/columns.ts";
import { readEnvValues, writeEnvValues } from "./env-file.ts";
import { findChrome, writeChromePath } from "./chrome.ts";
import { ask, confirm, say } from "./ui.ts";


// The project runs TypeScript through Node's own type stripping, which needs 24+.
const MIN_NODE_MAJOR = 24;

// Names of the two Windows scheduled tasks, and the scripts that register them.
const BOT_TASK = "JobFinder Telegram Listener";
const PIPELINE_TASK = "JobFinder Pipeline";

const TEMPLATES: Array<{ from: string; to: string }> = [
  { from: ".env.example", to: ".env" },
  { from: "profile/profile.example.yaml", to: "profile/profile.yaml" },
  { from: "config/settings.example.yaml", to: "config/settings.yaml" },
];

// A step either finishes or hands the user something to do and stops the wizard.
export interface StepOutcome {
  done: boolean;
  detail: string;
  todo?: string[];
}

export interface SetupStep {
  title: string;
  run(): Promise<StepOutcome>;
}

function blocked(detail: string, ...todo: string[]): StepOutcome {
  return { done: false, detail, todo };
}

async function telegram(token: string, method: string): Promise<Record<string, unknown>> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`);
  return (await res.json()) as Record<string, unknown>;
}

async function trelloApi(
  credentials: { key: string; token: string },
  path: string,
  method = "GET",
  params: Record<string, string> = {}
): Promise<unknown> {
  const url = new URL(`https://api.trello.com/1${path}`);
  url.searchParams.set("key", credentials.key);
  url.searchParams.set("token", credentials.token);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  const res = await fetch(url, { method });
  if (!res.ok) {
    throw new Error(`Trello ${method} ${path}: ${res.status} ${await res.text()}`);
  }

  return res.json();
}

function taskExists(name: string): boolean {
  try {
    execFileSync("schtasks", ["/query", "/tn", name], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export const setupSteps: SetupStep[] = [
  {
    title: "Node version",
    async run() {
      const major = Number(process.versions.node.split(".")[0]);
      if (major < MIN_NODE_MAJOR) {
        return blocked(
          `Node ${process.versions.node} is too old`,
          `Install Node ${MIN_NODE_MAJOR} or newer from https://nodejs.org and run setup again.`
        );
      }

      return { done: true, detail: `Node ${process.versions.node}` };
    },
  },

  {
    title: "Config files",
    async run() {
      const created: string[] = [];
      for (const { from, to } of TEMPLATES) {
        if (!existsSync(resolve(rootDir, to))) {
          copyFileSync(resolve(rootDir, from), resolve(rootDir, to));
          created.push(to);
        }
      }

      return {
        done: true,
        detail: created.length > 0 ? `created ${created.join(", ")}` : "all present",
      };
    },
  },

  {
    title: "Your profile",
    async run() {
      const profile = parse(readFileSync(resolve(rootDir, "profile", "profile.yaml"), "utf8")) as {
        identity?: { name?: string; email?: string };
      };
      const name = profile.identity?.name ?? "";
      const email = profile.identity?.email ?? "";
      const untouched = name === "Jane Doe" || email.endsWith("@example.com") || name === "";

      if (untouched) {
        return blocked(
          "profile.yaml still holds the example data",
          "Open profile/profile.yaml and replace every field with your own data.",
          "This file is the only source of facts for scoring and for your CV — nothing gets invented from elsewhere.",
          "Then run setup again."
        );
      }

      return { done: true, detail: `profile for ${name}` };
    },
  },

  {
    title: "Telegram bot",
    async run() {
      let token = readEnvValues()["TELEGRAM_BOT_TOKEN"] ?? "";
      if (!token) {
        say();
        say("  Open Telegram, write to @BotFather, send /newbot and follow the prompts.");
        say("  It answers with a token that looks like 123456789:AAE....");
        token = await ask("  Paste the token:");
        if (!token) {
          return blocked("no token given", "Create the bot in @BotFather and run setup again.");
        }
        writeEnvValues({ TELEGRAM_BOT_TOKEN: token });
      }

      const me = await telegram(token, "getMe");
      if (!me["ok"]) {
        return blocked(
          "Telegram rejected the token",
          "Check TELEGRAM_BOT_TOKEN in .env against what @BotFather gave you."
        );
      }

      const botName = (me["result"] as { username: string }).username;
      let chatId = readEnvValues()["TELEGRAM_CHAT_ID"] ?? "";
      if (!chatId) {
        say();
        say(`  Open the chat with @${botName} in Telegram and send it any message.`);
        await ask("  Press Enter once you have:");

        const updates = (await telegram(token, "getUpdates")) as {
          result?: Array<{ message?: { chat: { id: number } } }>;
        };
        const found = (updates.result ?? []).map((update) => update.message?.chat.id).filter(Boolean);
        const lastChatId = found.at(-1);
        if (!lastChatId) {
          return blocked(
            "no message from you yet",
            `Send a message to @${botName} in Telegram, then run setup again.`
          );
        }

        chatId = String(lastChatId);
        writeEnvValues({ TELEGRAM_CHAT_ID: chatId });
      }

      return { done: true, detail: `@${botName}, chat ${chatId}` };
    },
  },

  {
    title: "Trello board",
    async run() {
      const env = readEnvValues();
      let key = env["TRELLO_API_KEY"] ?? "";
      let token = env["TRELLO_TOKEN"] ?? "";

      if (!key || !token) {
        say();
        say("  Open https://trello.com/power-ups/admin — create a Power-Up (any name),");
        say("  then on its API key tab copy the key, and follow the 'Token' link next to it.");
        key = key || (await ask("  API key:"));
        token = token || (await ask("  Token:"));
        if (!key || !token) {
          return blocked("no Trello credentials", "Get both values from the page above and run setup again.");
        }
        writeEnvValues({ TRELLO_API_KEY: key, TRELLO_TOKEN: token });
      }

      const credentials = { key, token };
      try {
        await trelloApi(credentials, "/members/me", "GET", { fields: "username" });
      } catch {
        return blocked("Trello rejected the credentials", "Check TRELLO_API_KEY and TRELLO_TOKEN in .env.");
      }

      let boardId = env["TRELLO_BOARD_ID"] ?? "";
      if (!boardId) {
        const board = (await trelloApi(credentials, "/boards", "POST", {
          name: "Job Finder",
          defaultLists: "false",
        })) as { id: string };

        boardId = board.id;
        writeEnvValues({ TRELLO_BOARD_ID: boardId });
      }

      const board = (await trelloApi(credentials, `/boards/${boardId}`, "GET", {
        fields: "name,shortUrl",
      })) as { name: string; shortUrl: string };
      const lists = (await trelloApi(credentials, `/boards/${boardId}/lists`, "GET", {
        filter: "open",
        fields: "name",
      })) as Array<{ name: string }>;

      const existing = lists.map((list) => list.name);
      for (const name of COLUMN_ORDER) {
        if (!existing.includes(name)) {
          await trelloApi(credentials, "/lists", "POST", { name, idBoard: boardId, pos: "bottom" });
        }
      }

      return { done: true, detail: `"${board.name}" ${board.shortUrl}` };
    },
  },

  {
    title: "Claude access",
    async run() {
      if (readEnvValues()["ANTHROPIC_API_KEY"]) {
        return { done: true, detail: "using ANTHROPIC_API_KEY" };
      }

      try {
        execFileSync("where", ["claude"], { stdio: "ignore" });
        return { done: true, detail: "using the Claude CLI (claude -p)" };
      } catch {
        return blocked(
          "no way to reach Claude",
          "Either install the Claude Code CLI (npm i -g @anthropic-ai/claude-code) and log in,",
          "or put an API key from https://console.anthropic.com into ANTHROPIC_API_KEY in .env.",
          "Scoring and CV generation both need one of the two."
        );
      }
    },
  },

  {
    title: "Chrome",
    async run() {
      const settings = parse(readFileSync(resolve(rootDir, "config", "settings.yaml"), "utf8")) as {
        chromePath?: string;
      };
      if (settings.chromePath) {
        return { done: true, detail: settings.chromePath };
      }

      const found = findChrome();
      if (!found) {
        return blocked(
          "Chrome not found",
          "Install Chrome from https://google.com/chrome (it renders your CV to PDF),",
          "or set chromePath in config/settings.yaml by hand if it lives somewhere unusual."
        );
      }

      writeChromePath(found);
      return { done: true, detail: found };
    },
  },

  {
    title: "Gmail monitor (optional)",
    async run() {
      const env = readEnvValues();
      if (env["GMAIL_USER"] && env["GMAIL_APP_PASSWORD"]) {
        return { done: true, detail: env["GMAIL_USER"] };
      }

      say();
      say("  The bot can watch your inbox for replies from employers and for LinkedIn job alerts.");
      say("  It needs a Google app password (not your normal one): https://myaccount.google.com/apppasswords");
      if (!(await confirm("  Set it up now?"))) {
        return { done: true, detail: "skipped — the rest works without it" };
      }

      const user = await ask("  Gmail address:");
      const password = await ask("  App password:");
      if (!user || !password) {
        return { done: true, detail: "skipped — the rest works without it" };
      }

      writeEnvValues({ GMAIL_USER: user, GMAIL_APP_PASSWORD: password });
      return { done: true, detail: user };
    },
  },

  {
    title: "Database",
    async run() {
      // Imported here, not at the top: creating the connection also creates the
      // schema, and it needs the config files the earlier steps just wrote.
      const { db } = await import("../../shared/db.ts");
      const row = db.prepare("SELECT COUNT(*) AS count FROM jobs").get() as { count: number };

      return { done: true, detail: `data/jobs.db ready, ${row.count} jobs stored` };
    },
  },

  {
    title: "Background tasks",
    async run() {
      const installed = [BOT_TASK, PIPELINE_TASK].filter(taskExists);
      if (installed.length === 2) {
        return { done: true, detail: "both scheduled tasks registered" };
      }

      say();
      say("  Two Windows tasks keep this running without you: the bot starts when you log in,");
      say("  and the job search runs every 2 hours. Your PC has to be on for them to fire.");
      if (!(await confirm("  Register them now?"))) {
        return { done: true, detail: "skipped — start it by hand with `npm start`" };
      }

      for (const script of ["register-listener.ps1", "register-schedule.ps1"]) {
        execFileSync(
          "powershell",
          ["-ExecutionPolicy", "Bypass", "-File", resolve(rootDir, "scripts", script)],
          { stdio: "inherit" }
        );
      }

      return { done: true, detail: "scheduled tasks registered and the bot started" };
    },
  },
];
