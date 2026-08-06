const LEVER_APPLY = /\/apply\/?$/;

const NO_QUERY = -1;

const splitOffQuery = (url: string): [string, string] => {
  const at = url.search(/[?#]/);

  return at === NO_QUERY ? [url, ""] : [url.slice(0, at), url.slice(at)];
};

const rewritten = (url: string, rewrite: (path: string) => string): string => {
  const [path, query] = splitOffQuery(url);

  return rewrite(path) + query;
};

export function scannableFormUrl(url: string): string | null {
  if (/greenhouse\.io\//.test(url)) {
    return url;
  }

  if (/jobs(\.eu)?\.lever\.co\//.test(url)) {
    return rewritten(url, (path) => path.replace(LEVER_APPLY, "") + "/apply");
  }

  if (/ashbyhq\.com\//.test(url)) {
    return rewritten(url, (path) => (path.endsWith("/application") ? path : path + "/application"));
  }

  return null;
}
