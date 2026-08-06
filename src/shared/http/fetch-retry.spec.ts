import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchJson, fetchText, fetchWithRetry } from "#shared/http/fetch-retry.ts";


const RETRY_DELAY_MS = 3000;

const REQUEST_TIMEOUT_MS = 25000;

const ERROR_BODY_CHARS = 300;

const ONE_TICK_MS = 1;

const BOTH_ATTEMPTS = RETRY_DELAY_MS * 2;

const ONCE = 1;

const TWICE = 2;

const fetchSpy = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetchSpy(url, init));

const answering = (ok: boolean, status: number, body = "{}"): Response =>
  ({
    ok,
    status,
    json: async () => JSON.parse(body),
    text: async () => body,
  }) as unknown as Response;

const settled = async <T>(pending: Promise<T>): Promise<T> => {
  const caught = pending.catch((error: unknown) => error as T);
  await vi.advanceTimersByTimeAsync(BOTH_ATTEMPTS);

  return caught;
};

describe("fetchJson()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should return the parsed body of a good response", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200, '{"jobs":[]}'));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toEqual({ jobs: [] });
  });

  it("should ask only once when the first attempt works", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should send a browser user agent, since some boards refuse anything else", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200));

    await settled(fetchJson("https://example.com/api"));

    const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Record<string, string>;

    expect(headers["user-agent"]).toContain("Mozilla/5.0");
  });

  it("should cap each attempt, so one hung source cannot stall the pass", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200));
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");

    await settled(fetchJson("https://example.com/api"));

    expect(timeoutSpy).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
    timeoutSpy.mockRestore();
  });

  it("should hand that cap to fetch as the signal it must obey", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("should try again after a server error", async () => {
    fetchSpy
      .mockResolvedValueOnce(answering(false, 503))
      .mockResolvedValue(answering(true, 200, '{"ok":1}'));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toEqual({ ok: 1 });
  });

  it("should try again after the network threw", async () => {
    fetchSpy
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockResolvedValue(answering(true, 200, '{"ok":1}'));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toEqual({ ok: 1 });
  });

  it("should try again after being rate limited", async () => {
    fetchSpy
      .mockResolvedValueOnce(answering(false, 429))
      .mockResolvedValue(answering(true, 200, '{"ok":1}'));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy).toHaveBeenCalledTimes(TWICE);
  });

  it("should not try again after a not-found, which a retry cannot fix", async () => {
    fetchSpy.mockResolvedValue(answering(false, 404));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should not try again after a forbidden either", async () => {
    fetchSpy.mockResolvedValue(answering(false, 403));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should give up after the second attempt rather than loop", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy).toHaveBeenCalledTimes(TWICE);
  });

  it("should report the status it gave up on", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toMatchObject({
      message: expect.stringContaining("HTTP 500"),
    });
  });

  it("should name the url it gave up on", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toMatchObject({
      message: expect.stringContaining("https://example.com/api"),
    });
  });

  it("should report the network failure when that is what it ended on", async () => {
    fetchSpy.mockRejectedValue(new Error("socket hang up"));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toMatchObject({
      message: "socket hang up",
    });
  });
});

describe("what a refusal says", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should quote the body, which is where an API says what it disliked", async () => {
    fetchSpy.mockResolvedValue(answering(false, 400, '{"message":"invalid idList"}'));

    await expect(settled(fetchJson("https://example.com/api"))).resolves.toMatchObject({
      message: expect.stringContaining("invalid idList"),
    });
  });

  it("should strip the tags out of an HTML error page", async () => {
    fetchSpy.mockResolvedValue(
      answering(false, 504, "<html><h1>504 Gateway Timeout</h1><p>too much traffic</p></html>")
    );

    const failure = (await settled(fetchJson("https://example.com/api"))) as Error;

    expect(failure.message).toContain("504 Gateway Timeout too much traffic");
    expect(failure.message).not.toContain("<h1>");
  });

  it("should keep the whole refusal on one line, since the log is one line per event", async () => {
    fetchSpy.mockResolvedValue(answering(false, 504, "first line\nsecond line"));

    const failure = (await settled(fetchJson("https://example.com/api"))) as Error;

    expect(failure.message).not.toContain("\n");
  });

  it("should cap the body, so an error page cannot fill the log", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500, `${"x".repeat(ERROR_BODY_CHARS)}overflow`));

    const failure = (await settled(fetchJson("https://example.com/api"))) as Error;

    expect(failure.message).not.toContain("overflow");
  });

  it("should name the caller's label instead of the url, which carries credentials", async () => {
    fetchSpy.mockResolvedValue(answering(false, 401, "nope"));

    const failure = (await settled(
      fetchWithRetry("https://api.example.com/1/cards?token=secret", {}, "Example GET /cards")
    )) as unknown as Error;

    expect(failure.message).toContain("Example GET /cards");
    expect(failure.message).not.toContain("secret");
  });
});

describe("which requests are worth a second try", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should try a read again, since asking twice costs nothing", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500));

    await settled(fetchWithRetry("https://example.com/api", { method: "GET" }));

    expect(fetchSpy).toHaveBeenCalledTimes(TWICE);
  });

  it("should send a write once, because the first try may have landed", async () => {
    fetchSpy.mockResolvedValue(answering(false, 504));

    await settled(fetchWithRetry("https://example.com/api", { method: "POST" }));

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should recognise a write however the caller spelled the method", async () => {
    fetchSpy.mockResolvedValue(answering(false, 504));

    await settled(fetchWithRetry("https://example.com/api", { method: "post" }));

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should not try a write again after the network threw either", async () => {
    fetchSpy.mockRejectedValue(new Error("socket hang up"));

    await settled(fetchWithRetry("https://example.com/api", { method: "PUT" }));

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should give each attempt its own deadline, not one shared by both", async () => {
    fetchSpy
      .mockResolvedValueOnce(answering(false, 500))
      .mockResolvedValue(answering(true, 200));

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy.mock.calls[0]?.[1]?.signal).not.toBe(fetchSpy.mock.calls[1]?.[1]?.signal);
  });

  it("should wait between the two attempts rather than ask twice at once", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500));

    const pending = fetchJson("https://example.com/api").catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - ONE_TICK_MS);

    expect(fetchSpy).toHaveBeenCalledTimes(ONCE);

    await vi.advanceTimersByTimeAsync(ONE_TICK_MS);
    await pending;

    expect(fetchSpy).toHaveBeenCalledTimes(TWICE);
  });

  it("should keep the caller's own headers next to the user agent", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200));

    await settled(
      fetchWithRetry("https://example.com/api", {
        method: "POST",
        headers: { "content-type": "application/json" },
      })
    );

    const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Record<string, string>;

    expect(headers["content-type"]).toBe("application/json");
    expect(headers["user-agent"]).toContain("Mozilla/5.0");
  });

  it("should give up without sleeping once more after the last attempt", async () => {
    fetchSpy.mockResolvedValue(answering(false, 500));

    const pending = fetchJson("https://example.com/api").catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);

    await expect(pending).resolves.toBeInstanceOf(Error);
  });
});

describe("fetchText()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should return the body unparsed, which is what an HTML page needs", async () => {
    fetchSpy.mockResolvedValue(answering(true, 200, "<html>hi</html>"));

    await expect(settled(fetchText("https://example.com/page"))).resolves.toBe("<html>hi</html>");
  });

  it("should retry a page the same way as an API call", async () => {
    fetchSpy
      .mockResolvedValueOnce(answering(false, 502))
      .mockResolvedValue(answering(true, 200, "ok"));

    await expect(settled(fetchText("https://example.com/page"))).resolves.toBe("ok");
  });
});
