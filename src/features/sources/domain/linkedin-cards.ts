import { collapseWhitespace, decodeEntities } from "#shared/text/html-text.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


// LinkedIn's guest endpoint answers with a list of <li> cards and no API. The
// markup is matched rather than parsed: a DOM parser would be a dependency for
// one page whose classes are the only stable thing about it anyway.
const FULL_LINK = /class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/;

const TITLE = /class="base-search-card__title[^"]*"[^>]*>\s*([\s\S]*?)\s*<\//;

const COMPANY_LINK = /class="base-search-card__subtitle[^"]*"[^>]*>\s*<a[^>]*>\s*([\s\S]*?)\s*<\//;

const COMPANY_PLAIN = /class="base-search-card__subtitle[^"]*"[^>]*>\s*([\s\S]*?)\s*<\//;

const LOCATION = /class="job-search-card__location[^"]*"[^>]*>\s*([\s\S]*?)\s*<\//;

const POSTED_AT = /<time[^>]*datetime="([^"]+)"/;

const readable = (text: string): string => collapseWhitespace(decodeEntities(text));

// A card's link carries tracking parameters that differ between two fetches of
// the same job, so they are cut — the url is what dedup compares.
const withoutTracking = (url: string): string => url.split("?")[0] ?? url;

export function extractCards(html: string): RawJob[] {
  const cards = html.split(/<li[\s>]/).slice(1);

  return cards.flatMap((card) => {
    const url = card.match(FULL_LINK)?.[1];
    const title = card.match(TITLE)?.[1];
    if (!url || !title) {
      return [];
    }

    const company = card.match(COMPANY_LINK)?.[1] ?? card.match(COMPANY_PLAIN)?.[1];

    return [
      {
        source: "linkedin-guest",
        title: readable(title),
        company: readable(company ?? ""),
        location: readable(card.match(LOCATION)?.[1] ?? ""),
        url: withoutTracking(url),
        postedAt: card.match(POSTED_AT)?.[1],
      },
    ];
  });
}
