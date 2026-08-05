// Job URLs whose apply form is a plain, no-login ATS page we can scrape.
// Everything else — LinkedIn, Workday, a company's own portal — needs a session
// or renders behind a wall, and is answered manually.
export function scannableFormUrl(url: string): string | null {
  if (/greenhouse\.io\//.test(url)) {
    return url;
  }

  if (/jobs(\.eu)?\.lever\.co\//.test(url)) {
    return url.replace(/\/apply\/?$/, "") + "/apply";
  }

  if (/ashbyhq\.com\//.test(url)) {
    return url.endsWith("/application") ? url : url + "/application";
  }

  return null;
}
