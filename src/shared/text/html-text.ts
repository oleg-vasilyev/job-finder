const NAMED_CHARACTERS: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

const ENTITY = /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi;
const HEX_ENTITY = /^#x([0-9a-f]+)$/i;
const DECIMAL_ENTITY = /^#(\d+)$/;

const COMMENT = /<!--[\s\S]*?-->/g;
const SCRIPT_OR_STYLE = /<(script|style)\b[\s\S]*?<\/\1\s*>/gi;
const TAG = /<(?:[^>"']|"[^"]*"|'[^']*')*>/g;

const HEX = 16;
const HIGHEST_CODEPOINT = 0x10ffff;

const FIRST_GROUP = 1;

const codepointIn = (body: string): number | undefined => {
  const hex = HEX_ENTITY.exec(body)?.[FIRST_GROUP];
  if (hex !== undefined) {
    return parseInt(hex, HEX);
  }

  const decimal = DECIMAL_ENTITY.exec(body)?.[FIRST_GROUP];

  return decimal === undefined ? undefined : Number(decimal);
};

const characterFor = (body: string): string | undefined => {
  const named = NAMED_CHARACTERS[body.toLowerCase()];
  if (named !== undefined) {
    return named;
  }

  const codepoint = codepointIn(body);

  return codepoint !== undefined && codepoint <= HIGHEST_CODEPOINT
    ? String.fromCodePoint(codepoint)
    : undefined;
};

export const decodeEntities = (text: string): string =>
  text.replace(ENTITY, (whole: string, body: string) => characterFor(body) ?? whole);

export const stripTags = (html: string): string =>
  html.replace(COMMENT, " ").replace(SCRIPT_OR_STYLE, " ").replace(TAG, " ");

export const collapseWhitespace = (text: string): string => text.replace(/\s+/g, " ").trim();

export const plainText = (html: string): string =>
  collapseWhitespace(decodeEntities(stripTags(html)));
