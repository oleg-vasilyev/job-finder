import { fetchText } from "#shared/http/fetch-retry.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


// Cap a stored description so a single posting can't bloat the DB.
const DESCRIPTION_CHARS = 8000;

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

const strip = (html: string) =>
  decode(html.replace(/<br[^>]*>|<\/li>|<\/p>/g, "\n").replace(/<[^>]+>/g, " "));

export async function fetchLinkedInJob(jobId: string): Promise<RawJob | null> {
  const url = `https://www.linkedin.com/jobs/view/${jobId}/`;
  const html = await fetchText(url);
  const title =
    html.match(/class="top-card-layout__title[^"]*"[^>]*>\s*([\s\S]*?)\s*</)?.[1] ??
    html.match(/<h1[^>]*>\s*([\s\S]*?)\s*<\/h1>/)?.[1];
  if (!title) {
    return null;
  }

  const company = html.match(/class="topcard__org-name-link[^"]*"[^>]*>\s*([\s\S]*?)\s*</)?.[1] ?? "";
  const location =
    html.match(/class="topcard__flavor topcard__flavor--bullet[^"]*"[^>]*>\s*([\s\S]*?)\s*</)?.[1] ?? "";
  const description = html.match(/class="show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  return {
    source: "linkedin-alert",
    sourceId: jobId,
    title: decode(title),
    company: decode(company),
    location: decode(location),
    url,
    description: description ? strip(description).slice(0, DESCRIPTION_CHARS) : "",
  };
}
