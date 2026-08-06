import { plainText } from "#shared/text/html-text.ts";
import { DESCRIPTION_CHARS } from "#shared/jobs/description-cap.ts";


const MARKUP_OPENS = /class="show-more-less-html__markup[^"]*"[^>]*>/;
const DIV_TAG = /<(\/?)div\b/gi;

const WHOLE_MATCH = 0;
const SLASH_GROUP = 1;

const NOTHING_OPEN = 0;

const endOfMarkup = (html: string, from: number): number => {
  let open = 1;

  for (const tag of html.slice(from).matchAll(DIV_TAG)) {
    open = tag[SLASH_GROUP] ? open - 1 : open + 1;

    if (open === NOTHING_OPEN) {
      return from + tag.index;
    }
  }

  return html.length;
};

export function extractDescription(html: string): string | null {
  const opening = MARKUP_OPENS.exec(html);
  if (opening === null) {
    return null;
  }

  const from = opening.index + opening[WHOLE_MATCH].length;

  return plainText(html.slice(from, endOfMarkup(html, from))).slice(0, DESCRIPTION_CHARS);
}
