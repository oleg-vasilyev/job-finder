// Trello board columns — the single source of truth for their names.
// Referenced everywhere instead of magic strings, and created by setup.
// Order matters: setup creates them left-to-right in this order.
export const COLUMNS = {
  inbox: "Inbox",
  review: "Review",
  readyToApprove: "Ready to approve",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected / Archived",
} as const;

export const COLUMN_ORDER: string[] = [
  COLUMNS.inbox,
  COLUMNS.review,
  COLUMNS.readyToApprove,
  COLUMNS.applied,
  COLUMNS.interview,
  COLUMNS.offer,
  COLUMNS.rejected,
];
