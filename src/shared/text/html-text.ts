// Turning a scraped page into something a scorer can read. Three sources had
// their own copy of the entity table; they compose these instead.
//
// The three steps stay separate because the order matters and the call sites
// genuinely differ: decoding before stripping tags feeds `&lt;script&gt;` to the
// tag stripper, which then eats it as markup. Stripping first keeps it as text.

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

// What every source ends up wanting: readable text with no markup left in it.
export const plainText = (html: string): string =>
  collapseWhitespace(decodeEntities(stripTags(html)));
