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

export const TrelloAction = {
  CommentCard: "commentCard",
} as const;

export type TrelloAction = (typeof TrelloAction)[keyof typeof TrelloAction];
