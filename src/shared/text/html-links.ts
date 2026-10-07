import { escapeHtml } from "#shared/text/html-escape.ts";


const ADDRESS_IN_TEXT = /https:\/\/[^\s<>"]*[^\s<>".,;:!?)]/g;

const SCHEME = "https://";

export function htmlLink(url: string, text: string): string {
  return `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;
}

export function linkedHtml(text: string): string {
  const parts: string[] = [];
  let shown = 0;

  for (const match of text.matchAll(ADDRESS_IN_TEXT)) {
    const url = match[0];
    parts.push(escapeHtml(text.slice(shown, match.index)), htmlLink(url, url.slice(SCHEME.length)));
    shown = match.index + url.length;
  }

  parts.push(escapeHtml(text.slice(shown)));

  return parts.join("");
}
