// SQLite hands back values typed as loosely as the file allows: a column
// declared INTEGER can hold text, and a column added by ALTER TABLE is null in
// every row written before it existed. Coercing here, away from the connection,
// is what lets the mapping be tested without a database.

const ZERO = 0;

export const numberOr = (value: unknown, fallback: number): number => {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "bigint") {
    return Number(value);
  }

  return fallback;
};

export const num = (value: unknown): number => numberOr(value, ZERO);

export const nullableNum = (value: unknown): number | null =>
  value === null || value === undefined ? null : numberOr(value, ZERO);

export const text = (value: unknown): string => (typeof value === "string" ? value : "");

export const nullableText = (value: unknown): string | null =>
  typeof value === "string" ? value : null;
