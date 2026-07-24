const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

// Per-request timeout, retry count, and backoff between attempts.
const REQUEST_TIMEOUT_MS = 25000;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 3000;

async function fetchWithRetry(url: string, init: RequestInit = {}): Promise<Response> {
  const opts: RequestInit = {
    ...init,
    headers: { "user-agent": UA, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  };

  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, opts);
      if (res.ok) {
        return res;
      }

      lastError = new Error(`HTTP ${res.status} for ${url}`);

      // Don't retry client errors except rate-limiting (429).
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        break;
      }
    } catch (e) {
      lastError = e;
    }

    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
  }

  throw lastError;
}

export const fetchJson = async (url: string): Promise<unknown> => (await fetchWithRetry(url)).json();
export const fetchText = async (url: string): Promise<string> => (await fetchWithRetry(url)).text();
