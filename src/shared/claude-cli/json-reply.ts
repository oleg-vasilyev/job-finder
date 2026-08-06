const JSON_ERROR_TRUNC = 200;

const NOT_FOUND = -1;

const NOTHING_OPEN = 0;

const FIRST_GROUP = 1;

const FENCED = /```(?:json)?\s*\n([\s\S]*?)\n?```/;

const ESCAPE = "\\";
const QUOTE = '"';

const OPENS = new Set(["[", "{"]);
const CLOSES = new Set(["]", "}"]);

const endOfValue = (text: string, start: number): number => {
  let open = NOTHING_OPEN;
  let inString = false;
  let escaped = false;

  for (let at = start; at < text.length; at++) {
    const character = text[at] ?? "";

    if (escaped) {
      escaped = false;
    } else if (character === ESCAPE) {
      escaped = true;
    } else if (character === QUOTE) {
      inString = !inString;
    } else if (inString) {
      continue;
    } else if (OPENS.has(character)) {
      open++;
    } else if (CLOSES.has(character)) {
      open--;
      if (open === NOTHING_OPEN) {
        return at + 1;
      }
    }
  }

  return text.length;
};

const valueIn = (text: string): string => {
  const start = text.search(/[[{]/);
  if (start === NOT_FOUND) {
    throw new Error(`no JSON found in reply: ${text.slice(0, JSON_ERROR_TRUNC)}`);
  }

  return text.slice(start, endOfValue(text, start));
};

const parsedOrNothing = (text: string): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: JSON.parse(valueIn(text)) };
  } catch {
    return { ok: false };
  }
};

export function parseJsonReply(reply: string): unknown {
  const fenced = FENCED.exec(reply)?.[FIRST_GROUP];
  const fromFence = fenced === undefined ? { ok: false as const } : parsedOrNothing(fenced);
  if (fromFence.ok) {
    return fromFence.value;
  }

  return JSON.parse(valueIn(reply));
}
