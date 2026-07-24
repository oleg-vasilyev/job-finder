// Small scoped logger with levels. Replaces raw console.* across the app so
// output is consistent (timestamp + level + scope) and filterable via the
// LOG_LEVEL env var. Usage: const log = createLogger("scope"); log.info("...").

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;

type Level = keyof typeof LEVELS;

// Width the level name is padded to, so scopes line up in the output.
const LEVEL_WIDTH = 5;

const configured = (process.env.LOG_LEVEL ?? "info").toLowerCase() as Level;
const threshold = LEVELS[configured] ?? LEVELS.info;

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export function createLogger(scope: string): Logger {
  const emit = (level: Level, message: string): void => {
    if (LEVELS[level] < threshold) {
      return;
    }

    const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(LEVEL_WIDTH)} ${scope}: ${message}`;
    const sink = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    sink(line);
  };

  return {
    debug: (message) => emit("debug", message),
    info: (message) => emit("info", message),
    warn: (message) => emit("warn", message),
    error: (message) => emit("error", message),
  };
}
