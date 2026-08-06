import { collapseWhitespace, stripTags } from "#shared/text/html-text.ts";
import { sleep } from "#shared/timing/sleep.ts";
import { Method } from "#shared/http/http-states.ts";


const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const REQUEST_TIMEOUT_MS = 25000;
const MAX_ATTEMPTS = 2;
const ONE_ATTEMPT = 1;
const RETRY_DELAY_MS = 3000;

const CLIENT_ERROR_FIRST = 400;
const CLIENT_ERROR_LAST = 500;
const TOO_MANY_REQUESTS = 429;

const ERROR_BODY_CHARS = 300;

const attemptsFor = (method: string): number =>
  method.toUpperCase() === Method.Get ? MAX_ATTEMPTS : ONE_ATTEMPT;

const isFinal = (status: number): boolean =>
  status >= CLIENT_ERROR_FIRST && status < CLIENT_ERROR_LAST && status !== TOO_MANY_REQUESTS;

const refusalOf = async (res: Response, label: string): Promise<Error> => {
  const body = collapseWhitespace(stripTags(await res.text())).slice(0, ERROR_BODY_CHARS);

  return new Error(`HTTP ${res.status} for ${label}: ${body}`);
};

export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  label = url
): Promise<Response> {
  const attempts = attemptsFor(init.method ?? Method.Get);

  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "user-agent": UA, ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.ok) {
        return res;
      }

      lastError = await refusalOf(res, label);

      if (isFinal(res.status)) {
        break;
      }
    } catch (e) {
      lastError = e;
    }

    if (attempt + 1 < attempts) {
      await sleep(RETRY_DELAY_MS);
    }
  }

  throw lastError;
}

export const fetchJson = async (url: string): Promise<unknown> => (await fetchWithRetry(url)).json();
export const fetchText = async (url: string): Promise<string> => (await fetchWithRetry(url)).text();
