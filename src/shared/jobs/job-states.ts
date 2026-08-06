export const JobStatus = {
  New: "new",
  Scored: "scored",
  Archived: "archived",
  OnBoard: "on_board",
  Applied: "applied",
  Interview: "interview",
  Rejected: "rejected",
  Closed: "closed",
  Skipped: "skipped",
} as const;

export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const asJobStatus = (value: string): JobStatus =>
  Object.values(JobStatus).find((status) => status === value) ?? JobStatus.New;

export const JobSource = {
  Remotive: "remotive",
  RemoteOk: "remoteok",
  LinkedInGuest: "linkedin-guest",
} as const;

export type JobSource = (typeof JobSource)[keyof typeof JobSource];

export const RoleType = {
  Contributor: "ic",
  Manager: "em",
} as const;

export type RoleType = (typeof RoleType)[keyof typeof RoleType];
