export const Platform = {
  Windows: "win32",
  Mac: "darwin",
} as const;

export type Platform = (typeof Platform)[keyof typeof Platform];

export const Reach = {
  Accepted: "accepted",
  Rejected: "rejected",
  Unreachable: "unreachable",
} as const;

export type Reach = (typeof Reach)[keyof typeof Reach];
