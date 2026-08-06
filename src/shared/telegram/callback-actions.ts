export const CallbackAction = {
  Approve: "approve",
  Decline: "decline",
  Done: "done",
  Cancel: "cancel",
} as const;

export type CallbackAction = (typeof CallbackAction)[keyof typeof CallbackAction];
