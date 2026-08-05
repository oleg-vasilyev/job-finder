import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchJson, fetchText } from "#shared/http/fetch-retry.ts";


const RETRY_DELAY_MS = 3000;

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

// Every failed attempt sleeps before the next one, so a settled promise needs
// the clock moved past both delays.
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

    await settled(fetchJson("https://example.com/api"));

    expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBeDefined();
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
