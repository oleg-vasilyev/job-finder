import { loadEnv } from "#shared/config/env.ts";
import { Level } from "#shared/logging/log-states.ts";


const RANK: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SINKS: Record<Level, (line: string) => void> = {
  debug: console.log,
  info: console.log,
  warn: console.warn,
  error: console.error,
};

const LEVEL_WIDTH = 5;

const asLevel = (value: string | undefined): Level =>
  Object.values(Level).find((level) => level === value?.toLowerCase()) ?? Level.Info;

const threshold = RANK[asLevel(loadEnv()["LOG_LEVEL"])];

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export function createLogger(scope: string): Logger {
  const emit = (level: Level, message: string): void => {
    if (RANK[level] < threshold) {
      return;
    }

    SINKS[level](
      `${new Date().toISOString()} ${level.toUpperCase().padEnd(LEVEL_WIDTH)} ${scope}: ${message}`
    );
  };

  return {
    debug: (message) => emit(Level.Debug, message),
    info: (message) => emit(Level.Info, message),
    warn: (message) => emit(Level.Warn, message),
    error: (message) => emit(Level.Error, message),
  };
}
