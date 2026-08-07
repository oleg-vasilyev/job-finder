export const TextRoute = {
  AddUrl: "add-url",
  AddWithoutUrl: "add-without-url",
  Review: "review",
  Help: "help",
  None: "none",
} as const;

export type TextRoute = (typeof TextRoute)[keyof typeof TextRoute];

export const Command = {
  Add: "add",
  Review: "review",
  Help: "help",
  Start: "start",
} as const;

export type Command = (typeof Command)[keyof typeof Command];

export const COMMAND_PREFIX = "/";

export const slash = (command: Command): string => `${COMMAND_PREFIX}${command}`;
