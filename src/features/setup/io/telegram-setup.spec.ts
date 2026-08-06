import { beforeEach, describe, expect, it, vi } from "vitest";
import { Reach } from "#setup/domain/setup-states.ts";


const fetchSpy = vi.fn();

vi.stubGlobal("fetch", (url: string) => fetchSpy(url));

const { botUsername, lastChatId } = await import("#setup/io/telegram-setup.ts");

const TOKEN = "123456789:AAE";

const answers = (body: unknown): { json: () => Promise<unknown> } => ({
  json: () => Promise.resolve(body),
});

const urlCalled = (): string => fetchSpy.mock.calls[0]?.[0] as string;

describe("botUsername()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchSpy.mockResolvedValue(answers({ ok: true, result: { username: "job_finder_bot" } }));
  });

  it("should ask Telegram who the token belongs to", async () => {
    await botUsername(TOKEN);

    expect(urlCalled()).toBe("https://api.telegram.org/bot123456789:AAE/getMe");
  });

  it("should hand back the bot's username", async () => {
    expect(await botUsername(TOKEN)).toEqual({
      reach: Reach.Accepted,
      username: "job_finder_bot",
    });
  });

  it("should report a refusal when Telegram rejected the token", async () => {
    fetchSpy.mockResolvedValue(answers({ ok: false, description: "Unauthorized" }));

    expect(await botUsername(TOKEN)).toEqual({ reach: Reach.Rejected });
  });

  it("should read the refusal from the envelope rather than a thrown error", async () => {
    fetchSpy.mockResolvedValue(answers({ ok: false }));

    await expect(botUsername(TOKEN)).resolves.toEqual({ reach: Reach.Rejected });
  });

  it("should tell a network failure apart from a refusal, which is what saves the token", async () => {
    fetchSpy.mockRejectedValue(new Error("fetch failed"));

    expect(await botUsername(TOKEN)).toEqual({ reach: Reach.Unreachable });
  });

  it("should not throw when Telegram cannot be reached at all", async () => {
    fetchSpy.mockRejectedValue(new Error("fetch failed"));

    await expect(botUsername(TOKEN)).resolves.toBeDefined();
  });
});

describe("lastChatId()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchSpy.mockResolvedValue(answers({ ok: true, result: [] }));
  });

  it("should ask Telegram for the messages the bot has received", async () => {
    await lastChatId(TOKEN);

    expect(urlCalled()).toBe("https://api.telegram.org/bot123456789:AAE/getUpdates");
  });

  it("should hand back the chat the message came from", async () => {
    fetchSpy.mockResolvedValue(
      answers({ ok: true, result: [{ message: { chat: { id: -100777 } } }] })
    );

    expect(await lastChatId(TOKEN)).toBe("-100777");
  });

  it("should take the latest chat when several messages arrived", async () => {
    fetchSpy.mockResolvedValue(
      answers({
        ok: true,
        result: [{ message: { chat: { id: 1 } } }, { message: { chat: { id: 2 } } }],
      })
    );

    expect(await lastChatId(TOKEN)).toBe("2");
  });

  it("should hand back nothing when the user has not written yet", async () => {
    expect(await lastChatId(TOKEN)).toBeNull();
  });

  it("should hand back nothing when the answer carried no updates at all", async () => {
    fetchSpy.mockResolvedValue(answers({ ok: true }));

    expect(await lastChatId(TOKEN)).toBeNull();
  });

  it("should ignore an update that is not a message", async () => {
    fetchSpy.mockResolvedValue(
      answers({ ok: true, result: [{ callback_query: { id: "cb-1" } }] })
    );

    expect(await lastChatId(TOKEN)).toBeNull();
  });

  it("should skip a non-message update and take the message after it", async () => {
    fetchSpy.mockResolvedValue(
      answers({ ok: true, result: [{ message: { chat: { id: 5 } } }, { edited_message: {} }] })
    );

    expect(await lastChatId(TOKEN)).toBe("5");
  });
});
