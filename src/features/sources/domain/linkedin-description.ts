import { plainText } from "#shared/text/html-text.ts";
import { DESCRIPTION_CHARS } from "#shared/jobs/description-cap.ts";


const POSTING_MARKUP = /class="show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/;


export function extractDescription(html: string): string | null {
  const markup = POSTING_MARKUP.exec(html)?.[1];
  if (markup === undefined) {
    return null;
  }

  return plainText(markup).slice(0, DESCRIPTION_CHARS);
}
