import { beforeEach, describe, expect, it, vi } from "vitest";
import { Reach } from "#setup/domain/setup-states.ts";
import { COLUMN_ORDER } from "#shared/trello/board-columns.ts";
import type { StepOutcome } from "#setup/domain/setup-step.ts";


const isNodeSupportedSpy = vi.fn();
const isProfileFilledSpy = vi.fn();
const findChromeSpy = vi.fn();
const writeChromePathSpy = vi.fn();
const askSpy = vi.fn();
const confirmSpy = vi.fn();
const saySpy = vi.fn();
const sayAllSpy = vi.fn();
const readEnvValuesSpy = vi.fn();
const writeEnvValuesSpy = vi.fn();
const copyMissingTemplatesSpy = vi.fn();
const countStoredJobsSpy = vi.fn();
const isClaudeInstalledSpy = vi.fn();
const readChromePathSpy = vi.fn();
const readProfileIdentitySpy = vi.fn();
const botUsernameSpy = vi.fn();
const lastChatIdSpy = vi.fn();
const addMissingColumnsSpy = vi.fn();
const createBoardSpy = vi.fn();
const checkCredentialsSpy = vi.fn();
const readBoardSpy = vi.fn();

const autostart = {
  mechanism: "Windows Task Scheduler",
  isInstalled: vi.fn(),
  install: vi.fn(),
  removeLegacySearchTask: vi.fn(),
};

let autostartSupported = true;

vi.mock("#setup/domain/node-version.ts", () => ({
  isNodeSupported: (version: string) => isNodeSupportedSpy(version),
  MIN_NODE_MAJOR: 24,
}));

vi.mock("#setup/domain/profile-filled.ts", () => ({
  isProfileFilled: (name: string, email: string) => isProfileFilledSpy(name, email),
}));

vi.mock("#setup/autostart/index.ts", () => ({
  autostart,
  get autostartSupported() {
    return autostartSupported;
  },
}));

vi.mock("#setup/io/chrome.ts", () => ({
  findChrome: () => findChromeSpy(),
  writeChromePath: (path: string) => writeChromePathSpy(path),
}));

vi.mock("#setup/io/console.ts", () => ({
  ask: (question: string) => askSpy(question),
  confirm: (question: string) => confirmSpy(question),
  say: (line?: string) => saySpy(line),
  sayAll: (lines: readonly string[]) => sayAllSpy(lines),
}));

vi.mock("#setup/io/env-file.ts", () => ({
  readEnvValues: () => readEnvValuesSpy(),
  writeEnvValues: (updates: Record<string, string>) => writeEnvValuesSpy(updates),
}));

vi.mock("#setup/io/project-files.ts", () => ({
  copyMissingTemplates: () => copyMissingTemplatesSpy(),
  countStoredJobs: () => countStoredJobsSpy(),
  isClaudeInstalled: () => isClaudeInstalledSpy(),
  readChromePath: () => readChromePathSpy(),
  readProfileIdentity: () => readProfileIdentitySpy(),
}));

vi.mock("#setup/io/telegram-setup.ts", () => ({
  botUsername: (token: string) => botUsernameSpy(token),
  lastChatId: (token: string) => lastChatIdSpy(token),
}));

vi.mock("#setup/io/trello-setup.ts", () => ({
  addMissingColumns: (credentials: unknown, boardId: string, columns: string[]) =>
    addMissingColumnsSpy(credentials, boardId, columns),
  createBoard: (credentials: unknown, name: string) => createBoardSpy(credentials, name),
  checkCredentials: (credentials: unknown) => checkCredentialsSpy(credentials),
  readBoard: (credentials: unknown, boardId: string) => readBoardSpy(credentials, boardId),
}));

const { setupSteps } = await import("#setup/steps.ts");

const stepNamed = (title: string) => setupSteps.find((step) => step.title === title)!;

const run = (title: string): Promise<StepOutcome> => stepNamed(title).run();

const TRELLO_ENV = {
  TRELLO_API_KEY: "the-key",
  TRELLO_TOKEN: "the-token",
  TRELLO_BOARD_ID: "board-1",
};

describe("setupSteps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    autostartSupported = true;

    isNodeSupportedSpy.mockReturnValue(true);
    isProfileFilledSpy.mockReturnValue(true);
    readProfileIdentitySpy.mockReturnValue({ name: "Alex Doe", email: "alex@gmail.com" });
    copyMissingTemplatesSpy.mockReturnValue([]);
    readEnvValuesSpy.mockReturnValue({});
    askSpy.mockResolvedValue("");
    confirmSpy.mockResolvedValue(false);
    botUsernameSpy.mockResolvedValue({ reach: Reach.Accepted, username: "job_finder_bot" });
    lastChatIdSpy.mockResolvedValue("-100777");
    checkCredentialsSpy.mockResolvedValue(Reach.Accepted);
    createBoardSpy.mockResolvedValue("board-1");
    readBoardSpy.mockResolvedValue({ name: "Job Finder", shortUrl: "https://trello.com/b/abc" });
    addMissingColumnsSpy.mockResolvedValue(undefined);
    isClaudeInstalledSpy.mockReturnValue(true);
    readChromePathSpy.mockReturnValue("");
    findChromeSpy.mockReturnValue("/usr/bin/google-chrome");
    countStoredJobsSpy.mockResolvedValue(42);
    autostart.isInstalled.mockReturnValue(true);
    autostart.removeLegacySearchTask.mockReturnValue(false);
    autostart.install.mockResolvedValue(undefined);
  });

  it("should run the ten steps in the order a first install needs them", () => {
    expect(setupSteps.map((step) => step.title)).toEqual([
      "Node version",
      "Config files",
      "Your profile",
      "Telegram bot",
      "Trello board",
      "Claude access",
      "Chrome",
      "Gmail monitor (optional)",
      "Database",
      "Autostart",
    ]);
  });

  describe("Node version", () => {
    it("should pass on a supported Node", async () => {
      expect((await run("Node version")).done).toBe(true);
    });

    it("should report the version it is running on", async () => {
      expect((await run("Node version")).detail).toBe(`Node ${process.versions.node}`);
    });

    it("should block on a Node too old to strip types", async () => {
      isNodeSupportedSpy.mockReturnValue(false);

      expect((await run("Node version")).done).toBe(false);
    });

    it("should say which version to install", async () => {
      isNodeSupportedSpy.mockReturnValue(false);

      expect((await run("Node version")).todo?.[0]).toContain("Install Node 24 or newer");
    });
  });

  describe("Config files", () => {
    it("should say so when every file is already there", async () => {
      expect((await run("Config files")).detail).toBe("all present");
    });

    it("should list what it created", async () => {
      copyMissingTemplatesSpy.mockReturnValue([".env", "config/settings.yaml"]);

      expect((await run("Config files")).detail).toBe("created .env, config/settings.yaml");
    });

    it("should never block, since it can always copy the templates", async () => {
      copyMissingTemplatesSpy.mockReturnValue([".env"]);

      expect((await run("Config files")).done).toBe(true);
    });
  });

  describe("Your profile", () => {
    it("should judge the profile by its name and address", async () => {
      await run("Your profile");

      expect(isProfileFilledSpy).toHaveBeenCalledWith("Alex Doe", "alex@gmail.com");
    });

    it("should name whose profile it read", async () => {
      expect((await run("Your profile")).detail).toBe("profile for Alex Doe");
    });

    it("should block on a profile still holding the example data", async () => {
      isProfileFilledSpy.mockReturnValue(false);

      expect((await run("Your profile")).done).toBe(false);
    });

    it("should say the profile is the only source of facts", async () => {
      isProfileFilledSpy.mockReturnValue(false);

      expect((await run("Your profile")).todo?.join(" ")).toContain(
        "the only source of facts"
      );
    });
  });

  describe("Telegram bot", () => {
    it("should ask for a token when there is none", async () => {
      await run("Telegram bot");

      expect(askSpy).toHaveBeenCalledWith("  Paste the token:");
    });

    it("should save a token it was given", async () => {
      askSpy.mockResolvedValue("123:AAE");

      await run("Telegram bot");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({ TELEGRAM_BOT_TOKEN: "123:AAE" });
    });

    it("should block when no token was given", async () => {
      expect((await run("Telegram bot")).detail).toBe("no token given");
    });

    it("should say where to get a token", async () => {
      expect((await run("Telegram bot")).todo).toEqual([
        "Create the bot in @BotFather and run setup again.",
      ]);
    });

    it("should not save an empty token", async () => {
      await run("Telegram bot");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });

    it("should not ask again for a token it already has", async () => {
      readEnvValuesSpy.mockReturnValue({
        TELEGRAM_BOT_TOKEN: "123:AAE",
        TELEGRAM_CHAT_ID: "-100777",
      });

      await run("Telegram bot");

      expect(askSpy).not.toHaveBeenCalled();
    });

    it("should check the token against Telegram", async () => {
      readEnvValuesSpy.mockReturnValue({
        TELEGRAM_BOT_TOKEN: "123:AAE",
        TELEGRAM_CHAT_ID: "-100777",
      });

      await run("Telegram bot");

      expect(botUsernameSpy).toHaveBeenCalledWith("123:AAE");
    });

    it("should forget a token Telegram refused, so the next run asks again", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "bad" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Rejected });

      await run("Telegram bot");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({ TELEGRAM_BOT_TOKEN: "" });
    });

    it("should block on a token Telegram refused", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "bad" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Rejected });

      expect((await run("Telegram bot")).detail).toBe("Telegram rejected the token");
    });

    it("should say to paste the token again", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "bad" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Rejected });

      expect((await run("Telegram bot")).todo).toEqual([
        "Run setup again and paste the token from @BotFather once more.",
      ]);
    });

    it("should keep the token when Telegram could not be reached at all", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Unreachable });

      await run("Telegram bot");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });

    it("should say the network is the suspect rather than the token", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Unreachable });

      expect((await run("Telegram bot")).detail).toBe("could not reach Telegram");
    });

    it("should say the token was left alone", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Unreachable });

      expect((await run("Telegram bot")).todo?.join(" ")).toContain("untouched");
    });

    it("should not go looking for a chat it cannot name the bot for", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      botUsernameSpy.mockResolvedValue({ reach: Reach.Unreachable });

      await run("Telegram bot");

      expect(lastChatIdSpy).not.toHaveBeenCalled();
    });

    it("should turn a step that threw into a block, not a stack trace", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      botUsernameSpy.mockRejectedValue(new Error("getaddrinfo ENOTFOUND"));

      expect((await run("Telegram bot")).detail).toBe(
        "Telegram bot could not be checked: getaddrinfo ENOTFOUND"
      );
    });

    it("should say nothing after a crashed step has run yet", async () => {
      botUsernameSpy.mockRejectedValue(new Error("boom"));
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });

      expect((await run("Telegram bot")).todo?.join(" ")).toContain("nothing after this step has run");
    });

    it("should wait for the user to write to the bot before reading the chat", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });

      await run("Telegram bot");

      expect(askSpy).toHaveBeenCalledWith("  Press Enter once you have:");
    });

    it("should save the chat it found", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });

      await run("Telegram bot");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({ TELEGRAM_CHAT_ID: "-100777" });
    });

    it("should finish once it has found the chat", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });

      expect((await run("Telegram bot")).detail).toBe("@job_finder_bot, chat -100777");
    });

    it("should block when the user has not written to the bot yet", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      lastChatIdSpy.mockResolvedValue(null);

      expect((await run("Telegram bot")).detail).toBe("no message from you yet");
    });

    it("should save no chat when it found none", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      lastChatIdSpy.mockResolvedValue(null);

      await run("Telegram bot");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });

    it("should name the bot to write to", async () => {
      readEnvValuesSpy.mockReturnValue({ TELEGRAM_BOT_TOKEN: "123:AAE" });
      lastChatIdSpy.mockResolvedValue(null);

      expect((await run("Telegram bot")).todo?.[0]).toContain("@job_finder_bot");
    });

    it("should report the bot and the chat when both are settled", async () => {
      readEnvValuesSpy.mockReturnValue({
        TELEGRAM_BOT_TOKEN: "123:AAE",
        TELEGRAM_CHAT_ID: "-100777",
      });

      expect((await run("Telegram bot")).detail).toBe("@job_finder_bot, chat -100777");
    });
  });

  describe("Trello board", () => {
    it("should block when no credentials were given", async () => {
      expect((await run("Trello board")).detail).toBe("no Trello credentials");
    });

    it("should say where to get the credentials", async () => {
      expect((await run("Trello board")).todo).toEqual([
        "Get both values from the page above and run setup again.",
      ]);
    });

    it("should block when only the key was given", async () => {
      askSpy.mockResolvedValueOnce("the-key").mockResolvedValueOnce("");

      expect((await run("Trello board")).detail).toBe("no Trello credentials");
    });

    it("should save nothing when only the key was given", async () => {
      askSpy.mockResolvedValueOnce("the-key").mockResolvedValueOnce("");

      await run("Trello board");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });

    it("should still ask for the token when only the key is stored", async () => {
      readEnvValuesSpy.mockReturnValue({ TRELLO_API_KEY: "the-key" });

      await run("Trello board");

      expect(askSpy.mock.calls.map(([question]) => question)).toEqual(["  Token:"]);
    });

    it("should go on to Trello once both were supplied", async () => {
      askSpy.mockResolvedValueOnce("the-key").mockResolvedValueOnce("the-token");

      await run("Trello board");

      expect(checkCredentialsSpy).toHaveBeenCalledWith({ key: "the-key", token: "the-token" });
    });

    it("should ask for the key and the token", async () => {
      await run("Trello board");

      expect(askSpy.mock.calls.map(([question]) => question)).toEqual([
        "  API key:",
        "  Token:",
      ]);
    });

    it("should save the credentials it was given", async () => {
      askSpy.mockResolvedValue("value");

      await run("Trello board");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({
        TRELLO_API_KEY: "value",
        TRELLO_TOKEN: "value",
      });
    });

    it("should not ask again for credentials it already has", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);

      await run("Trello board");

      expect(askSpy).not.toHaveBeenCalled();
    });

    it("should not rewrite credentials it already has", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);

      await run("Trello board");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });

    it("should check the credentials against Trello", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);

      await run("Trello board");

      expect(checkCredentialsSpy).toHaveBeenCalledWith({ key: "the-key", token: "the-token" });
    });

    it("should forget credentials Trello refused", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Rejected);

      await run("Trello board");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({ TRELLO_API_KEY: "", TRELLO_TOKEN: "" });
    });

    it("should block on credentials Trello refused", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Rejected);

      expect((await run("Trello board")).detail).toBe("Trello rejected the credentials");
    });

    it("should keep the credentials when Trello could not be reached at all", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Unreachable);

      await run("Trello board");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });

    it("should say the network is the suspect rather than the credentials", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Unreachable);

      expect((await run("Trello board")).detail).toBe("could not reach Trello");
    });

    it("should say the key and token were left alone", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Unreachable);

      expect((await run("Trello board")).todo?.join(" ")).toContain("untouched");
    });

    it("should block rather than carry on to the board when Trello is unreachable", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Unreachable);

      await run("Trello board");

      expect(readBoardSpy).not.toHaveBeenCalled();
    });

    it("should block on a board id Trello will not open, rather than crash the wizard", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      readBoardSpy.mockRejectedValue(new Error("Trello GET /boards/board-1: 404 not found"));

      expect((await run("Trello board")).detail).toContain("would not open board board-1");
    });

    it("should say where that stale id lives, it being the only way out", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      readBoardSpy.mockRejectedValue(new Error("404 not found"));

      expect((await run("Trello board")).todo?.join(" ")).toContain("TRELLO_BOARD_ID");
    });

    it("should not touch the columns of a board it could not read", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      readBoardSpy.mockRejectedValue(new Error("404 not found"));

      await run("Trello board");

      expect(addMissingColumnsSpy).not.toHaveBeenCalled();
    });

    it("should say to paste the Trello credentials again", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);
      checkCredentialsSpy.mockResolvedValue(Reach.Rejected);

      expect((await run("Trello board")).todo?.[0]).toBe(
        "Run setup again and paste the key and token once more."
      );
    });

    it("should create a board when there is none yet", async () => {
      readEnvValuesSpy.mockReturnValue({ ...TRELLO_ENV, TRELLO_BOARD_ID: "" });

      await run("Trello board");

      expect(createBoardSpy).toHaveBeenCalledWith(
        { key: "the-key", token: "the-token" },
        "Job Finder"
      );
    });

    it("should remember the board it created", async () => {
      readEnvValuesSpy.mockReturnValue({ ...TRELLO_ENV, TRELLO_BOARD_ID: "" });

      await run("Trello board");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({ TRELLO_BOARD_ID: "board-1" });
    });

    it("should not create a second board when one is known", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);

      await run("Trello board");

      expect(createBoardSpy).not.toHaveBeenCalled();
    });

    it("should add the columns the bot files cards into", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);

      await run("Trello board");

      expect(addMissingColumnsSpy).toHaveBeenCalledWith(
        { key: "the-key", token: "the-token" },
        "board-1",
        COLUMN_ORDER
      );
    });

    it("should report the board's name and link", async () => {
      readEnvValuesSpy.mockReturnValue(TRELLO_ENV);

      expect((await run("Trello board")).detail).toBe('"Job Finder" https://trello.com/b/abc');
    });
  });

  describe("Claude access", () => {
    it("should pass when the CLI is installed", async () => {
      expect((await run("Claude access")).detail).toBe("using the Claude CLI (claude -p)");
    });

    it("should block when it is not", async () => {
      isClaudeInstalledSpy.mockReturnValue(false);

      expect((await run("Claude access")).done).toBe(false);
    });

    it("should say how to install it", async () => {
      isClaudeInstalledSpy.mockReturnValue(false);

      expect((await run("Claude access")).todo?.[0]).toContain(
        "npm i -g @anthropic-ai/claude-code"
      );
    });
  });

  describe("Chrome", () => {
    it("should keep a path the settings already name", async () => {
      readChromePathSpy.mockReturnValue("C:\\Chrome\\chrome.exe");

      expect((await run("Chrome")).detail).toBe("C:\\Chrome\\chrome.exe");
    });

    it("should not go looking when the settings already name one", async () => {
      readChromePathSpy.mockReturnValue("C:\\Chrome\\chrome.exe");

      await run("Chrome");

      expect(findChromeSpy).not.toHaveBeenCalled();
    });

    it("should remember the Chrome it found", async () => {
      await run("Chrome");

      expect(writeChromePathSpy).toHaveBeenCalledWith("/usr/bin/google-chrome");
    });

    it("should report the Chrome it found", async () => {
      expect((await run("Chrome")).detail).toBe("/usr/bin/google-chrome");
    });

    it("should block when Chrome is nowhere to be found", async () => {
      findChromeSpy.mockReturnValue(undefined);

      expect((await run("Chrome")).detail).toBe("Chrome not found");
    });

    it("should say what Chrome is needed for", async () => {
      findChromeSpy.mockReturnValue(undefined);

      expect((await run("Chrome")).todo?.join(" ")).toContain("renders your CV to PDF");
    });
  });

  describe("Gmail monitor (optional)", () => {
    it("should report the address it is already watching", async () => {
      readEnvValuesSpy.mockReturnValue({
        GMAIL_USER: "someone@gmail.com",
        GMAIL_APP_PASSWORD: "app-password",
      });

      expect((await run("Gmail monitor (optional)")).detail).toBe("someone@gmail.com");
    });

    it("should offer to set it up when it is not configured", async () => {
      await run("Gmail monitor (optional)");

      expect(confirmSpy).toHaveBeenCalledWith("  Set it up now?");
    });

    it("should offer to set it up when only the address is stored", async () => {
      readEnvValuesSpy.mockReturnValue({ GMAIL_USER: "someone@gmail.com" });

      await run("Gmail monitor (optional)");

      expect(confirmSpy).toHaveBeenCalledTimes(1);
    });

    it("should ask nothing further when the user declines", async () => {
      await run("Gmail monitor (optional)");

      expect(askSpy).not.toHaveBeenCalled();
    });

    it("should carry on when the user declines", async () => {
      expect((await run("Gmail monitor (optional)")).done).toBe(true);
    });

    it("should say it was skipped rather than block on it", async () => {
      expect((await run("Gmail monitor (optional)")).detail).toBe(
        "skipped — the rest works without it"
      );
    });

    it("should ask for the address and the app password", async () => {
      confirmSpy.mockResolvedValue(true);
      askSpy.mockResolvedValue("value");

      await run("Gmail monitor (optional)");

      expect(askSpy.mock.calls.map(([question]) => question)).toEqual([
        "  Gmail address:",
        "  App password:",
      ]);
    });

    it("should save what it was given", async () => {
      confirmSpy.mockResolvedValue(true);
      askSpy.mockResolvedValueOnce("someone@gmail.com").mockResolvedValueOnce("app-password");

      await run("Gmail monitor (optional)");

      expect(writeEnvValuesSpy).toHaveBeenCalledWith({
        GMAIL_USER: "someone@gmail.com",
        GMAIL_APP_PASSWORD: "app-password",
      });
    });

    it("should skip rather than save half an answer", async () => {
      confirmSpy.mockResolvedValue(true);
      askSpy.mockResolvedValueOnce("someone@gmail.com").mockResolvedValueOnce("");

      await run("Gmail monitor (optional)");

      expect(writeEnvValuesSpy).not.toHaveBeenCalled();
    });
  });

  describe("Database", () => {
    it("should report how much is already stored", async () => {
      expect((await run("Database")).detail).toBe("data/jobs.db ready, 42 jobs stored");
    });

    it("should never block, since opening the file creates it", async () => {
      countStoredJobsSpy.mockResolvedValue(0);

      expect((await run("Database")).done).toBe(true);
    });
  });

  describe("Autostart", () => {
    it("should say so on a platform with no autostart", async () => {
      autostartSupported = false;

      expect((await run("Autostart")).detail).toContain("has no autostart yet");
    });

    it("should not touch the scheduler on a platform with no autostart", async () => {
      autostartSupported = false;

      await run("Autostart");

      expect(autostart.isInstalled).not.toHaveBeenCalled();
    });

    it("should report an autostart that is already registered", async () => {
      expect((await run("Autostart")).detail).toBe("registered with Windows Task Scheduler");
    });

    it("should sweep away the old separate search task", async () => {
      await run("Autostart");

      expect(autostart.removeLegacySearchTask).toHaveBeenCalledTimes(1);
    });

    it("should say when it removed the old task", async () => {
      autostart.removeLegacySearchTask.mockReturnValue(true);

      expect((await run("Autostart")).detail).toBe(
        "registered with Windows Task Scheduler, removed the old separate search task"
      );
    });

    it("should offer to register when it is not", async () => {
      autostart.isInstalled.mockReturnValue(false);

      await run("Autostart");

      expect(confirmSpy).toHaveBeenCalledWith("  Set that up now?");
    });

    it("should carry on when the user declines", async () => {
      autostart.isInstalled.mockReturnValue(false);

      expect((await run("Autostart")).detail).toBe("skipped — start it by hand with `npm start`");
    });

    it("should install nothing when the user declines", async () => {
      autostart.isInstalled.mockReturnValue(false);

      await run("Autostart");

      expect(autostart.install).not.toHaveBeenCalled();
    });

    it("should register when the user agrees", async () => {
      autostart.isInstalled.mockReturnValue(false);
      confirmSpy.mockResolvedValue(true);

      await run("Autostart");

      expect(autostart.install).toHaveBeenCalledTimes(1);
    });

    it("should say it registered and started", async () => {
      autostart.isInstalled.mockReturnValue(false);
      confirmSpy.mockResolvedValue(true);

      expect((await run("Autostart")).detail).toBe(
        "registered with Windows Task Scheduler and started"
      );
    });

    it("should say the computer has to be awake", async () => {
      autostart.isInstalled.mockReturnValue(false);

      await run("Autostart");

      expect(sayAllSpy.mock.calls[0]?.[0]?.join(" ")).toContain("has to be awake");
    });
  });
});
