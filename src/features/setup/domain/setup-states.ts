export const Platform = {
  Windows: "win32",
  Mac: "darwin",
} as const;

export type Platform = (typeof Platform)[keyof typeof Platform];
