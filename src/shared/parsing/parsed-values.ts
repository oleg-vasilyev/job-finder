export const isUnset = (value: unknown): boolean => value === undefined || value === null;

export const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : [];

export const asText = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

export const asWritten = (value: unknown): string => (isUnset(value) ? "" : String(value));

export const asString = (value: unknown, fallback: string): string =>
  typeof value === "string" && value.length > 0 ? value : fallback;

export const asIsoDate = (value: unknown): string | undefined => {
  if (typeof value !== "number" && typeof value !== "string") {
    return undefined;
  }

  const at = new Date(value);

  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
};

export const asNumeric = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

export const asNumber = (value: unknown, fallback: number): number =>
  asNumeric(value) ?? fallback;
