export const RunExit = {
  Clean: 0,
  Crashed: 1,
  StageFailed: 2,
} as const;

export type RunExit = (typeof RunExit)[keyof typeof RunExit];
