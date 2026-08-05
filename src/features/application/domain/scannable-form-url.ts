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
