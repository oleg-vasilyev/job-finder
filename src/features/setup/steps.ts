import { COLUMN_ORDER } from "#shared/trello/board-columns.ts";
import { copy } from "#setup/copy.en.ts";
import { isNodeSupported, MIN_NODE_MAJOR } from "#setup/domain/node-version.ts";
import { isProfileFilled } from "#setup/domain/profile-filled.ts";
import { blocked, finished, type SetupStep } from "#setup/domain/setup-step.ts";
import { autostart, autostartSupported } from "#setup/autostart/index.ts";
import { findChrome, writeChromePath } from "#setup/io/chrome.ts";
import { ask, confirm, say, sayAll } from "#setup/io/console.ts";
import { readEnvValues, writeEnvValues } from "#setup/io/env-file.ts";
import {
  copyMissingTemplates,
  countStoredJobs,
  isClaudeInstalled,
  readChromePath,
  readProfileIdentity,
} from "#setup/io/project-files.ts";
import { botUsername, lastChatId } from "#setup/io/telegram-setup.ts";
import {
  addMissingColumns,
  checkCredentials,
  createBoard,
  readBoard,
  type BoardSummary,
} from "#setup/io/trello-setup.ts";
import { Reach } from "#setup/domain/setup-states.ts";
import type { StepOutcome } from "#setup/domain/setup-step.ts";


const NOTHING = 0;

const guarded = (step: SetupStep): SetupStep => ({
  title: step.title,
  run: async () => {
    try {
      return await step.run();
    } catch (e) {
      return blocked(copy.stepFailed(step.title, (e as Error).message), [copy.stepFailedTodo]);
    }
  },
});

export const setupSteps: SetupStep[] = [
  { title: copy.stepNodeVersion, run: checkNodeVersion },
  { title: copy.stepConfigFiles, run: copyTemplates },
  { title: copy.stepProfile, run: checkProfile },
  { title: copy.stepTelegram, run: connectTelegram },
  { title: copy.stepTrello, run: connectTrello },
  { title: copy.stepClaude, run: checkClaude },
  { title: copy.stepChrome, run: findChromeForPdf },
  { title: copy.stepGmail, run: connectGmail },
  { title: copy.stepDatabase, run: openDatabase },
  { title: copy.stepAutostart, run: setUpAutostart },
].map(guarded);

async function checkNodeVersion(): Promise<StepOutcome> {
  const version = process.versions.node;

  return isNodeSupported(version)
    ? finished(copy.nodeOk(version))
    : blocked(copy.nodeTooOld(version), [copy.nodeUpgrade(String(MIN_NODE_MAJOR))]);
}

async function copyTemplates(): Promise<StepOutcome> {
  const created = copyMissingTemplates();

  return finished(
    created.length > NOTHING
      ? copy.filesCreated(created.join(copy.fileSeparator))
      : copy.filesPresent
  );
}

async function checkProfile(): Promise<StepOutcome> {
  const { name, email } = readProfileIdentity();

  return isProfileFilled(name, email)
    ? finished(copy.profileOk(name))
    : blocked(copy.profileUntouched, [...copy.profileTodo]);
}

async function connectTelegram(): Promise<StepOutcome> {
  const token = await askForToken();
  if (!token) {
    return blocked(copy.noToken, [copy.noTokenTodo]);
  }

  const identity = await botUsername(token);
  switch (identity.reach) {
    case Reach.Rejected:
      writeEnvValues({ TELEGRAM_BOT_TOKEN: "" });

      return blocked(copy.tokenRejected, [copy.tokenRejectedTodo]);

    case Reach.Unreachable:
      return blocked(copy.telegramUnreachable, [copy.telegramUnreachableTodo]);

    case Reach.Accepted:
      break;
  }

  const chatId = await askForChat(token, identity.username);
  if (!chatId) {
    return blocked(copy.noChat, [copy.noChatTodo(identity.username)]);
  }

  return finished(copy.telegramOk(identity.username, chatId));
}

async function askForToken(): Promise<string> {
  const known = readEnvValues()["TELEGRAM_BOT_TOKEN"] ?? "";
  if (known) {
    return known;
  }

  say();
  sayAll(copy.telegramIntro);
  const token = await ask(copy.askToken);
  if (token) {
    writeEnvValues({ TELEGRAM_BOT_TOKEN: token });
  }

  return token;
}

async function askForChat(token: string, botName: string): Promise<string> {
  const known = readEnvValues()["TELEGRAM_CHAT_ID"] ?? "";
  if (known) {
    return known;
  }

  say();
  say(copy.chatIntro(botName));
  await ask(copy.askSentMessage);

  const chatId = await lastChatId(token);
  if (chatId) {
    writeEnvValues({ TELEGRAM_CHAT_ID: chatId });
  }

  return chatId ?? "";
}

async function connectTrello(): Promise<StepOutcome> {
  const credentials = await askForTrelloCredentials();
  if (!credentials.key || !credentials.token) {
    return blocked(copy.noTrelloCredentials, [copy.noTrelloCredentialsTodo]);
  }

  switch (await checkCredentials(credentials)) {
    case Reach.Rejected:
      writeEnvValues({ TRELLO_API_KEY: "", TRELLO_TOKEN: "" });

      return blocked(copy.trelloRejected, [...copy.trelloRejectedTodo]);

    case Reach.Unreachable:
      return blocked(copy.trelloUnreachable, [copy.trelloUnreachableTodo]);

    case Reach.Accepted:
      break;
  }

  const boardId = readEnvValues()["TRELLO_BOARD_ID"] || (await makeBoard(credentials));

  let board: BoardSummary;
  try {
    board = await readBoard(credentials, boardId);
  } catch (e) {
    return blocked(copy.boardUnreadable(boardId, (e as Error).message), [
      ...copy.boardUnreadableTodo,
    ]);
  }

  await addMissingColumns(credentials, boardId, COLUMN_ORDER);

  return finished(copy.trelloOk(board.name, board.shortUrl));
}

async function askForTrelloCredentials(): Promise<{ key: string; token: string }> {
  const env = readEnvValues();
  const known = { key: env["TRELLO_API_KEY"] ?? "", token: env["TRELLO_TOKEN"] ?? "" };
  if (known.key && known.token) {
    return known;
  }

  say();
  sayAll(copy.trelloIntro);
  const key = known.key || (await ask(copy.askTrelloKey));
  const token = known.token || (await ask(copy.askTrelloToken));
  if (key && token) {
    writeEnvValues({ TRELLO_API_KEY: key, TRELLO_TOKEN: token });
  }

  return { key, token };
}

async function makeBoard(credentials: { key: string; token: string }): Promise<string> {
  const boardId = await createBoard(credentials, copy.boardName);
  writeEnvValues({ TRELLO_BOARD_ID: boardId });

  return boardId;
}

async function checkClaude(): Promise<StepOutcome> {
  return isClaudeInstalled()
    ? finished(copy.claudeOk)
    : blocked(copy.claudeMissing, [...copy.claudeMissingTodo]);
}

async function findChromeForPdf(): Promise<StepOutcome> {
  const configured = readChromePath();
  if (configured) {
    return finished(configured);
  }

  const found = findChrome();
  if (!found) {
    return blocked(copy.chromeMissing, [...copy.chromeMissingTodo]);
  }

  writeChromePath(found);

  return finished(found);
}

async function connectGmail(): Promise<StepOutcome> {
  const env = readEnvValues();
  if (env["GMAIL_USER"] && env["GMAIL_APP_PASSWORD"]) {
    return finished(env["GMAIL_USER"]);
  }

  say();
  sayAll(copy.gmailIntro);
  if (!(await confirm(copy.askGmailSetup))) {
    return finished(copy.gmailSkipped);
  }

  const user = await ask(copy.askGmailUser);
  const password = await ask(copy.askGmailPassword);
  if (!user || !password) {
    return finished(copy.gmailSkipped);
  }

  writeEnvValues({ GMAIL_USER: user, GMAIL_APP_PASSWORD: password });

  return finished(user);
}

async function openDatabase(): Promise<StepOutcome> {
  return finished(copy.databaseOk(String(await countStoredJobs())));
}

async function setUpAutostart(): Promise<StepOutcome> {
  if (!autostartSupported) {
    return finished(copy.autostartUnavailable(process.platform));
  }

  const legacyNote = autostart.removeLegacySearchTask()
    ? copy.autostartLegacyRemoved
    : copy.noLegacy;

  if (autostart.isInstalled()) {
    return finished(copy.autostartAlready(autostart.mechanism, legacyNote));
  }

  say();
  sayAll(copy.autostartIntro(autostart.mechanism));
  if (!(await confirm(copy.askAutostart))) {
    return finished(copy.autostartSkipped);
  }

  await autostart.install();

  return finished(copy.autostartInstalled(autostart.mechanism));
}
