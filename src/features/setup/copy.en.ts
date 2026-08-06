export const copy = {
  needsTerminal: [
    "Setup asks questions, so it needs a real terminal window.",
    "Open Command Prompt or PowerShell in the project folder and run: npm run setup",
  ],
  title: "Job Finder setup",
  headingRule: "─",

  stepLine: (position: string, title: string, detail: string) =>
    `${position} ${title}: ${detail}`,
  position: (index: string, total: string) => `[${index}/${total}]`,
  todoLine: (line: string) => `  → ${line}`,
  stoppedAt: (step: string) =>
    `Stopped at step ${step}. Do the above, then run \`npm run setup\` again.`,
  allSet: [
    "All set. Two commands from here:",
    "  npm start      — run the bot (approval buttons, /add, inbox watching)",
    "  npm run search — search for jobs once, right now",
  ],

  stepNodeVersion: "Node version",
  nodeTooOld: (version: string) => `Node ${version} is too old`,
  nodeUpgrade: (minimum: string) =>
    `Install Node ${minimum} or newer from https://nodejs.org and run setup again.`,
  nodeOk: (version: string) => `Node ${version}`,

  stepConfigFiles: "Config files",
  filesCreated: (files: string) => `created ${files}`,
  fileSeparator: ", ",
  filesPresent: "all present",

  stepProfile: "Your profile",
  profileUntouched: "profile.yaml still holds the example data",
  profileTodo: [
    "Open profile/profile.yaml and replace every field with your own data.",
    "This file is the only source of facts for scoring and for your CV — nothing gets invented from elsewhere.",
    "Then run setup again.",
  ],
  profileOk: (name: string) => `profile for ${name}`,

  stepTelegram: "Telegram bot",
  telegramIntro: [
    "  Open Telegram, write to @BotFather, send /newbot and follow the prompts.",
    "  It answers with a token that looks like 123456789:AAE....",
  ],
  askToken: "  Paste the token:",
  noToken: "no token given",
  noTokenTodo: "Create the bot in @BotFather and run setup again.",
  tokenRejected: "Telegram rejected the token",
  tokenRejectedTodo: "Run setup again and paste the token from @BotFather once more.",
  telegramUnreachable: "could not reach Telegram",
  telegramUnreachableTodo:
    "Your token is untouched — this looks like the network. Check the connection and run setup again.",
  chatIntro: (botName: string) =>
    `  Open the chat with @${botName} in Telegram and send it any message.`,
  askSentMessage: "  Press Enter once you have:",
  noChat: "no message from you yet",
  noChatTodo: (botName: string) =>
    `Send a message to @${botName} in Telegram, then run setup again.`,
  telegramOk: (botName: string, chatId: string) => `@${botName}, chat ${chatId}`,

  stepTrello: "Trello board",
  trelloIntro: [
    "  Open https://trello.com/power-ups/admin — create a Power-Up (any name),",
    "  then on its API key tab copy the key, and follow the 'Token' link next to it.",
  ],
  askTrelloKey: "  API key:",
  askTrelloToken: "  Token:",
  noTrelloCredentials: "no Trello credentials",
  noTrelloCredentialsTodo: "Get both values from the page above and run setup again.",
  trelloRejected: "Trello rejected the credentials",
  trelloRejectedTodo: [
    "Run setup again and paste the key and token once more.",
    "Both come from https://trello.com/power-ups/admin — the key is on the Power-Up's API key tab,",
    "and the token is behind the 'Token' link on that same page.",
  ],
  trelloUnreachable: "could not reach Trello",
  trelloUnreachableTodo:
    "Your key and token are untouched — this looks like the network. Check the connection and run setup again.",
  boardUnreadable: (boardId: string, reason: string) =>
    `Trello would not open board ${boardId}: ${reason}`,
  boardUnreadableTodo: [
    "That id is in .env as TRELLO_BOARD_ID. If the board was deleted or belongs to another account,",
    "clear that line and run setup again — a fresh board will be created.",
  ],
  stepFailed: (title: string, reason: string) => `${title} could not be checked: ${reason}`,
  stepFailedTodo: "Fix the above and run setup again — nothing after this step has run yet.",
  boardName: "Job Finder",
  trelloOk: (name: string, url: string) => `"${name}" ${url}`,

  stepClaude: "Claude access",
  claudeOk: "using the Claude CLI (claude -p)",
  claudeMissing: "the Claude CLI is not installed",
  claudeMissingTodo: [
    "Install it with: npm i -g @anthropic-ai/claude-code",
    "Then run `claude` once and log in with your Claude subscription.",
    "Scoring and CV generation both go through it.",
  ],

  stepChrome: "Chrome",
  chromeMissing: "Chrome not found",
  chromeMissingTodo: [
    "Install Chrome from https://google.com/chrome (it renders your CV to PDF),",
    "or set chromePath in config/settings.yaml by hand if it lives somewhere unusual.",
  ],

  stepGmail: "Gmail monitor (optional)",
  gmailIntro: [
    "  The bot can watch your inbox for replies from employers and for LinkedIn job alerts.",
    "  It needs a Google app password (not your normal one): https://myaccount.google.com/apppasswords",
  ],
  askGmailSetup: "  Set it up now?",
  askGmailUser: "  Gmail address:",
  askGmailPassword: "  App password:",
  gmailSkipped: "skipped — the rest works without it",

  stepDatabase: "Database",
  databaseOk: (count: string) => `data/jobs.db ready, ${count} jobs stored`,

  stepAutostart: "Autostart",
  autostartUnavailable: (platform: string) =>
    `${platform} has no autostart yet — run \`npm start\` yourself`,
  autostartIntro: (mechanism: string) => [
    `  The bot can start on its own with ${mechanism}: it comes up when you log in,`,
    "  searches for jobs every 2 hours and restarts itself if it ever crashes.",
    "  Your computer has to be awake for that to happen.",
  ],
  askAutostart: "  Set that up now?",
  autostartSkipped: "skipped — start it by hand with `npm start`",
  autostartAlready: (mechanism: string, legacyNote: string) =>
    `registered with ${mechanism}${legacyNote}`,
  autostartLegacyRemoved: ", removed the old separate search task",
  noLegacy: "",
  autostartInstalled: (mechanism: string) => `registered with ${mechanism} and started`,

  windowsMechanism: "Windows Task Scheduler",
  windowsConsoleChoice: [
    "  By default the bot runs in a console window that shows what it's doing.",
    "  Hidden instead, it runs in the background and writes to data\\bot.log.",
  ],
  askHideConsole: "  Hide the console window?",

  macosMechanism: "launchd",
  macosWrotePlist: (path: string) => `  wrote ${path}`,
  macosBootstrap: (target: string, path: string) => `  launchctl bootstrap ${target} ${path}`,
  macosKickstart: (service: string) => `  launchctl kickstart ${service}`,
  macosLogs: "  logs: data/bot.log and data/bot.error.log",

  noMechanism: (platform: string) => `no autostart for ${platform}`,
  autostartNotImplemented: (platform: string) => `autostart is not implemented for ${platform}`,

  confirmSuffix: (question: string) => `${question} [y/n]`,
  askSuffix: (question: string) => `${question} `,
} as const;
