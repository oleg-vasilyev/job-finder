
const ENTITIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/&amp;/g, "&"],
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&quot;/g, '"'],
];

export const decodeEntities = (text: string): string =>
  ENTITIES.reduce((decoded, [pattern, character]) => decoded.replace(pattern, character), text)
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));

export const stripTags = (html: string): string => html.replace(/<[^>]+>/g, " ");

export const collapseWhitespace = (text: string): string => text.replace(/\s+/g, " ").trim();

export const plainText = (html: string): string =>
  collapseWhitespace(decodeEntities(stripTags(html)));
