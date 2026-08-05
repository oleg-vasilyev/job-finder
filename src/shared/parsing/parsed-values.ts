// Reading a field off a tree nobody typed. Three kinds of document arrive here
// as `unknown` — settings.yaml and profile.yaml, which a person writes by hand,
// and the JSON a language model returns — and none of them can be trusted to
// have the shape the code wants. Every reader coerces rather than asserts, so a
// mistyped block falls back instead of crashing the bot on startup.

// A key written with nothing after it (`include:`) parses as null, not as a
// missing key, and it has to mean "use the derived list" like an absent key
// does — the alternative is an empty include list, which silently filters every
// job out.
export const isUnset = (value: unknown): boolean => value === undefined || value === null;

export const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : [];

// For a field whose absence the caller wants to see, rather than paper over.
export const asText = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

// For a field a board may send as a number and the code stores as text — an id,
// a count. Distinct from asText, which reports a non-string as missing rather
// than converting it.
export const asWritten = (value: unknown): string => (isUnset(value) ? "" : String(value));

export const asString = (value: unknown, fallback: string): string =>
  typeof value === "string" && value.length > 0 ? value : fallback;

export const asNumber = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
