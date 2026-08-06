import type { Server } from "node:http";
import { startBot, type BotProcess } from "../bot-process.ts";
import { createFakeTelegram, captionsOf, type FakeTelegram } from "../fake-telegram/fake-telegram.ts";
import { createFakeTrello, type FakeTrello } from "../fake-trello/fake-trello.ts";
import { startFakeServer } from "../fake-server.ts";
import {
  emptyTables,
  forgetScratchDatabases,
  resetDatabase,
  seedReportAlreadySent,
  seedScoredJob,
  storedJob,
  type StoredJob,
} from "../scratch-database.ts";
import { primeSchema } from "../schema-primer.ts";
import { databaseForWorker, portForWorker } from "../world-ports.ts";
import { pace, reportTo } from "../watch/watch-report.ts";
import { QUIET_MS, throttleFitsQuiet } from "./settling.ts";
import type { ChatMessage } from "../fake-telegram/chat-log.ts";
import type { Verdict } from "../watch/watch-snapshot.ts";

// One world per Vitest worker: a port, a fake Telegram, a fake board, a bot
// process and a database file. The database is created once — by the bot itself,
// applying its own schema — and only its rows are wiped between scenarios, so a
// scenario can be seeded *before* the bot ever ticks. That ordering is what keeps
// the daily digest from firing into a scenario that never asked for it.

const POLL_MS = 25;

const SETTLE_TIMEOUT_MS = 20000;

const READY_TIMEOUT_MS = 25000;

const LOG_LEVEL = "warn";

const NOTHING = 0;

const POLLS_BEFORE_CHECKS_ARE_DONE = 2;

const worker = process.env["VITEST_WORKER_ID"];

const port = portForWorker(worker);

const origin = `http://127.0.0.1:${String(port)}`;

const dbPath = databaseForWorker(worker);

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export interface PlannedJob {
  readonly title: string;
  readonly company: string;
  readonly url?: string;
  readonly score?: number;
  readonly summary?: string;
  readonly column: string;
  readonly packaged?: boolean;
}

export interface WorldPlan {
  readonly jobs: readonly PlannedJob[];
}

export interface SeededCard {
  readonly jobId: number;
  readonly cardId: string;
}

export interface World {
  open(name: string, plan: WorldPlan): Promise<void>;
  close(): Promise<void>;
  step(step: string): void;
  verdict(verdict: Verdict, detail: string | null): void;
  say(text: string): Promise<void>;
  tap(caption: string): Promise<void>;
  settle(): Promise<void>;
  seeded(): readonly SeededCard[];
  messages(): readonly ChatMessage[];
  texts(): readonly string[];
  lastText(): string;
  lastAnswer(): string;
  captionsOn(caption: string): readonly string[];
  linkOn(caption: string): string;
  commands(): readonly string[];
  columnOf(cardId: string): string;
  commentsOn(cardId: string): readonly string[];
  stored(jobId: number): StoredJob;
  botOutput(): string;
}

const telegram: FakeTelegram = createFakeTelegram();

const trello: FakeTrello = createFakeTrello();

let server: Server | null = null;

let bot: BotProcess | null = null;

let schemaReady = false;

const DEFAULT_SCORE = 82;

export const createWorld = (): World => {
  let seeded: SeededCard[] = [];
  let scenarioName = "";
  let currentStep = "";
  let currentVerdict: Verdict = "running";
  let currentDetail: string | null = null;

  const report = (): void => {
    reportTo({
      scenario: scenarioName,
      step: currentStep,
      verdict: currentVerdict,
      detail: currentDetail,
      messages: telegram.messages(),
      answers: telegram.answers(),
      commands: telegram.commands(),
      board: trello.board(),
      finished: false,
    });
  };

  // Every verb ends the same way: the chat is quiet, the page is told, and a
  // watched run waits long enough for the change to be read.
  const done = async (step: string): Promise<void> => {
    currentStep = step;
    report();
    await pace();
  };

  // The listener loops poll → due checks → poll, so the second poll is proof the
  // first round of scheduled checks has finished. Waiting for it is what lets a
  // scenario seed a card into "Ready to approve" and find that the bot has
  // already noticed by the time the first case runs.
  const waitUntilChecked = async (): Promise<void> => {
    const start = Date.now();

    while (Date.now() - start < READY_TIMEOUT_MS) {
      if (telegram.polls() >= POLLS_BEFORE_CHECKS_ARE_DONE) {
        return;
      }

      await sleep(POLL_MS);
    }

    throw new Error(`the bot never got through a poll\n${bot?.output() ?? ""}`);
  };

  const settle = async (): Promise<void> => {
    const start = Date.now();
    let drainedAt: number | null = null;

    while (Date.now() - start < SETTLE_TIMEOUT_MS) {
      if (telegram.pendingUpdates() > NOTHING) {
        drainedAt = null;
        await sleep(POLL_MS);
        continue;
      }

      drainedAt ??= Date.now();

      const lastEffectAt = Date.now() - telegram.msSinceLastEffect();

      if (Date.now() - Math.max(drainedAt, lastEffectAt) >= QUIET_MS) {
        return;
      }

      await sleep(POLL_MS);
    }

    throw new Error("the chat never went quiet — the bot is still working or has stalled");
  };

  const startFresh = async (): Promise<void> => {
    bot = startBot({ origin, dbPath, logLevel: LOG_LEVEL, echo: false });
    await waitUntilChecked();
  };

  const stopBot = async (): Promise<void> => {
    await bot?.stop();
    bot = null;
  };

  const seed = (plan: WorldPlan): void => {
    seedReportAlreadySent(dbPath);

    seeded = plan.jobs.map((job) => {
      const card = trello.addCard(`${job.title} — ${job.company}`, job.column);

      const jobId = seedScoredJob(dbPath, {
        title: job.title,
        company: job.company,
        url: job.url ?? `https://boards.example/${card.id}`,
        score: job.score ?? DEFAULT_SCORE,
        summary: job.summary ?? "A strong match on the stack.",
        cardId: card.id,
        packageDir: job.packaged === false ? undefined : `out/packages/e2e-${card.id}`,
      });

      return { jobId, cardId: card.id };
    });
  };

  return {
    open: async (name, plan) => {
      throttleFitsQuiet();

      scenarioName = name;
      currentVerdict = "running";
      currentDetail = null;

      server ??= await startFakeServer({ telegram, trello }, port);

      if (!schemaReady) {
        forgetScratchDatabases();
        resetDatabase(dbPath);
        primeSchema(dbPath);
        schemaReady = true;
      }

      await stopBot();
      trello.reset();
      telegram.beginScenario();
      emptyTables(dbPath);
      seed(plan);
      await startFresh();
      await settle();
      await done("the board is set");
    },

    close: stopBot,

    step: (step) => {
      currentStep = step;
      report();
    },

    verdict: (verdict, detail) => {
      currentVerdict = verdict;
      currentDetail = detail;
      report();
    },

    say: async (text) => {
      telegram.say(text);
      await settle();
      await done(`said "${text}"`);
    },

    tap: async (caption) => {
      const message = telegram.messageOffering(caption);
      const data = (message?.buttons ?? [])
        .flatMap((row) => row)
        .find((button) => button.text === caption)?.data;

      if (message === undefined || data === undefined) {
        throw new Error(
          `no button says "${caption}" — the chat offers ${JSON.stringify(
            telegram.messages().flatMap((each) => captionsOf(each))
          )}`
        );
      }

      telegram.tap(message.messageId, data);
      await settle();
      await done(`tapped "${caption}"`);
    },

    settle,

    seeded: () => seeded,

    messages: () => telegram.messages(),

    texts: () => telegram.messages().map((message) => message.text),

    lastText: () => telegram.messages().at(-1)?.text ?? "",

    lastAnswer: () => telegram.answers().at(-1) ?? "",

    captionsOn: (caption) => captionsOf(telegram.messageOffering(caption)),

    linkOn: (caption) =>
      telegram
        .messages()
        .flatMap((message) => message.buttons.flatMap((row) => row))
        .find((button) => button.text === caption)?.url ?? "",

    commands: () => telegram.commands().map((command) => command.command),

    columnOf: (cardId) => trello.columnOf(cardId),

    commentsOn: (cardId) => trello.commentsOn(cardId),

    stored: (jobId) => storedJob(dbPath, jobId),

    botOutput: () => bot?.output() ?? "",
  };
};
