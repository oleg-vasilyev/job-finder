import type { Server } from "node:http";
import { startBot, type BotProcess } from "../bot-process.ts";
import { createFakeTelegram, captionsOf, type FakeTelegram } from "../fake-telegram/fake-telegram.ts";
import { createFakeTrello, type FakeTrello } from "../fake-trello/fake-trello.ts";
import { createFakeBoards, type FakeBoards } from "../fake-boards/fake-boards.ts";
import { startFakeServer } from "../fake-server.ts";
import { runSearch, type SearchRun } from "../search-run.ts";
import {
  emptyTables,
  forgetJob,
  seedReportAlreadySent,
  seedScoredJob,
  storedJob,
  storedJobs,
  type JobRow,
  type StoredJob,
} from "../scratch-database.ts";
import { buildScratchHome } from "../scratch-home.ts";
import { primeSchema } from "../schema-primer.ts";
import { homeForWorker, portForWorker } from "../world-ports.ts";
import { pace, reportTo } from "../watch/watch-report.ts";
import { QUIET_MS, throttleFitsQuiet } from "./settling.ts";
import type { CardAttachment } from "../fake-trello/fake-trello.ts";
import type { ChatMessage } from "../fake-telegram/chat-log.ts";
import type { Verdict } from "../watch/watch-snapshot.ts";

// One world per Vitest worker: a port, a fake Telegram, a fake board, a bot
// process and a scratch home holding the bot's config, profile, database and
// packages. The database is created once — by the bot itself, applying its own
// schema — and only its rows are wiped between scenarios, so a scenario can be
// seeded *before* the bot ever ticks. That ordering is what keeps the daily
// digest from firing into a scenario that never asked for it.

const POLL_MS = 25;

const SETTLE_TIMEOUT_MS = 20000;

const READY_TIMEOUT_MS = 25000;

const LOG_LEVEL = "warn";

const NOTHING = 0;

const POLLS_BEFORE_CHECKS_ARE_DONE = 2;

const CLEAN_EXIT = 0;

const worker = process.env["VITEST_WORKER_ID"];

const port = portForWorker(worker);

const origin = `http://127.0.0.1:${String(port)}`;

// Built and primed once per worker: the folder is deleted whole, the shims are
// laid out in it, and the bot's own connection module writes the schema.
const home = buildScratchHome(homeForWorker(worker));

primeSchema(home.relative);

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
  readonly origin: string;
  open(name: string, plan: WorldPlan): Promise<void>;
  close(): Promise<void>;
  step(step: string): void;
  verdict(verdict: Verdict, detail: string | null): void;
  say(text: string): Promise<void>;
  tap(caption: string): Promise<void>;
  tapAgain(): Promise<void>;
  forget(jobId: number): void;
  searchForJobs(): Promise<SearchRun>;
  settle(): Promise<void>;
  seeded(): readonly SeededCard[];
  messages(): readonly ChatMessage[];
  texts(): readonly string[];
  lastText(): string;
  lastAnswer(): string;
  answers(): readonly string[];
  parseModes(): readonly string[];
  captionsOn(caption: string): readonly string[];
  linkOn(caption: string): string;
  commands(): readonly string[];
  columnOf(cardId: string): string;
  cardsIn(column: string): readonly string[];
  boardReads(): readonly string[];
  jobs(): readonly JobRow[];
  commentsOn(cardId: string): readonly string[];
  attachmentsOn(cardId: string): readonly CardAttachment[];
  stored(jobId: number): StoredJob;
  packageFolders(): readonly string[];
  packagedFiles(): readonly string[];
  packagedFile(name: string): string;
  packagedBytes(name: string): number;
  claudePrompts(): readonly string[];
  chromeRenders(): readonly string[];
  botOutput(): string;
}

const telegram: FakeTelegram = createFakeTelegram();

const trello: FakeTrello = createFakeTrello();

const boards: FakeBoards = createFakeBoards(`${origin}/boards`);

let server: Server | null = null;

let bot: BotProcess | null = null;

let lastWorkAt = Date.now();

const noteWork = (): void => {
  lastWorkAt = Date.now();
};

const DEFAULT_SCORE = 82;

export const createWorld = (): World => {
  let seeded: SeededCard[] = [];
  let scenarioName = "";
  let currentStep = "";
  let currentVerdict: Verdict = "running";
  let currentDetail: string | null = null;
  let lastTap: { messageId: number; data: string } | null = null;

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

      if (Date.now() - Math.max(drainedAt, lastWorkAt) >= QUIET_MS) {
        return;
      }

      await sleep(POLL_MS);
    }

    throw new Error("the chat never went quiet — the bot is still working or has stalled");
  };

  const startFresh = async (): Promise<void> => {
    bot = startBot({
      origin,
      home: home.relative,
      binDir: home.binDir,
      logLevel: LOG_LEVEL,
      echo: false,
    });
    await waitUntilChecked();
  };

  const stopBot = async (): Promise<void> => {
    await bot?.stop();
    bot = null;
  };

  const seed = (plan: WorldPlan): void => {
    seedReportAlreadySent(home.databasePath);

    seeded = plan.jobs.map((job) => {
      const card = trello.addCard(`${job.title} — ${job.company}`, job.column);

      const jobId = seedScoredJob(home.databasePath, {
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
    origin,

    open: async (name, plan) => {
      throttleFitsQuiet();

      scenarioName = name;
      currentVerdict = "running";
      currentDetail = null;

      server ??= await startFakeServer({ telegram, trello, boards }, port, noteWork);

      await stopBot();
      trello.reset();
      boards.reset();
      telegram.beginScenario();
      home.forgetLastScenario();
      emptyTables(home.databasePath);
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

      lastTap = { messageId: message.messageId, data };
      telegram.tap(message.messageId, data);
      await settle();
      await done(`tapped "${caption}"`);
    },

    // The same callback_data arriving twice, which is what a double tap or a
    // stale message in the operator's scrollback actually sends. It cannot go
    // through `tap`: by then the bot has usually rewritten the message and the
    // button is no longer there to find.
    tapAgain: async () => {
      if (lastTap === null) {
        throw new Error("nothing has been tapped yet, so there is nothing to tap again");
      }

      telegram.tap(lastTap.messageId, lastTap.data);
      await settle();
      await done("tapped the same button again");
    },

    forget: (jobId) => {
      forgetJob(home.databasePath, jobId);
    },

    searchForJobs: async () => {
      const run = await runSearch({
        origin,
        home: home.relative,
        binDir: home.binDir,
        logLevel: LOG_LEVEL,
        echo: false,
      });

      // A pipeline that failed says why in its own log, and an assertion on the
      // exit code cannot. Printing it here is what turned sixteen unreadable
      // failures into one line naming a blocked thread.
      if (run.status !== CLEAN_EXIT) {
        process.stdout.write(`\n  the search exited ${String(run.status)}:\n${run.output}\n`);
      }

      await settle();
      await done("searched for jobs");

      return run;
    },

    settle,

    seeded: () => seeded,

    messages: () => telegram.messages(),

    texts: () => telegram.messages().map((message) => message.text),

    lastText: () => telegram.messages().at(-1)?.text ?? "",

    lastAnswer: () => telegram.answers().at(-1) ?? "",

    answers: () => telegram.answers(),

    parseModes: () => telegram.parseModes(),

    captionsOn: (caption) => captionsOf(telegram.messageOffering(caption)),

    linkOn: (caption) =>
      telegram
        .messages()
        .flatMap((message) => message.buttons.flatMap((row) => row))
        .find((button) => button.text === caption)?.url ?? "",

    commands: () => telegram.commands().map((command) => command.command),

    columnOf: (cardId) => trello.columnOf(cardId),

    cardsIn: (column) =>
      trello
        .board()
        .find((each) => each.column === column)
        ?.cards.map((card) => card.name) ?? [],

    boardReads: () => boards.reads(),

    jobs: () => storedJobs(home.databasePath),

    commentsOn: (cardId) => trello.commentsOn(cardId),

    stored: (jobId) => storedJob(home.databasePath, jobId),

    attachmentsOn: (cardId) => trello.attachmentsOn(cardId),

    packageFolders: () => home.packageFolders(),

    packagedFiles: () => home.packagedFiles(),

    packagedFile: (name) => home.packagedFile(name),

    packagedBytes: (name) => home.packagedBytes(name),

    claudePrompts: () => home.claudePrompts(),

    chromeRenders: () => home.chromeRenders(),

    botOutput: () => bot?.output() ?? "",
  };
};
