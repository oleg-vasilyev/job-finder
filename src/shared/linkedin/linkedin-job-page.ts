import { collapseWhitespace, decodeEntities, stripTags } from "#shared/text/html-text.ts";
import { jobBoardRoots } from "#shared/http/job-board-roots.ts";
import { DESCRIPTION_CHARS } from "#shared/jobs/description-cap.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const TITLE_CARD = /class="top-card-layout__title[^"]*"[^>]*>\s*([\s\S]*?)\s*</;

const TITLE_HEADING = /<h1[^>]*>\s*([\s\S]*?)\s*<\/h1>/;

const COMPANY = /class="topcard__org-name-link[^"]*"[^>]*>\s*([\s\S]*?)\s*</;

const LOCATION = /class="topcard__flavor topcard__flavor--bullet[^"]*"[^>]*>\s*([\s\S]*?)\s*</;

const DESCRIPTION = /class="show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/;

const readable = (text: string): string => collapseWhitespace(decodeEntities(text));

export function jobPageUrl(jobId: string): string {
  return `${jobBoardRoots.linkedin}/jobs/view/${jobId}/`;
}

export function parseJobPage(html: string, jobId: string): RawJob | null {
  const title = html.match(TITLE_CARD)?.[1] ?? html.match(TITLE_HEADING)?.[1];
  if (!title) {
    return null;
  }

  const description = html.match(DESCRIPTION)?.[1];

  return {
    source: "linkedin-alert",
    sourceId: jobId,
    title: readable(title),
    company: readable(html.match(COMPANY)?.[1] ?? ""),
    location: readable(html.match(LOCATION)?.[1] ?? ""),
    url: jobPageUrl(jobId),
    description: description
      ? readable(stripTags(description)).slice(0, DESCRIPTION_CHARS)
      : "",
  };
}
