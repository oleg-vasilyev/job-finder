export const Level = {
  Debug: "debug",
  Info: "info",
  Warn: "warn",
  Error: "error",
} as const;

export type Level = (typeof Level)[keyof typeof Level];
