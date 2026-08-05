export const JobStatus = {
  New: "new",
  Scored: "scored",
  Archived: "archived",
  OnBoard: "on_board",
  Applied: "applied",
  Interview: "interview",
  Rejected: "rejected",
  Declined: "declined",
  Closed: "closed",
  Skipped: "skipped",
} as const;

export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const RoleType = {
  Contributor: "ic",
  Manager: "em",
} as const;

export type RoleType = (typeof RoleType)[keyof typeof RoleType];
