export const Method = {
  Get: "GET",
  Post: "POST",
  Put: "PUT",
  Delete: "DELETE",
} as const;

export type Method = (typeof Method)[keyof typeof Method];
