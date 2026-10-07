export const Effort = {
  Low: "low",
  Medium: "medium",
  High: "high",
  ExtraHigh: "xhigh",
  Max: "max",
} as const;

export type Effort = (typeof Effort)[keyof typeof Effort];
