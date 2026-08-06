import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";


const TEXT_LIMIT = 4000;

process.env["TELEGRAM_BOT_TOKEN"] = "token-123";
process.env["TELEGRAM_CHAT_ID"] = "-100777";

const fetchSpy = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetchSpy(url, init));

const {
  CHAT_ID,
  answerCallback,
  editMessageText,
  getUpdates,
  sendTelegram,
  setBotCommands,
} = await import("#shared/telegram/telegram-client.ts");

const answering = (envelope: unknown): Response =>
  ({ status: 200, text: async () => JSON.stringify(envelope) }) as unknown as Response;

const answeringWith = (status: number, body: string): Response =>
  ({ status, text: async () => body }) as unknown as Response;

const urlCalled = (): string => fetchSpy.mock.calls[0]?.[0] ?? "";

const payloadSent = (): Record<string, unknown> =>
  JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body ?? "{}")) as Record<string, unknown>;

describe("the Telegram client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockResolvedValue(answering({ ok: true, result: [] }));
  });

  it("should read the chat it talks to out of the environment", () => {
    expect(CHAT_ID).toBe("-100777");
  });

  it("should put the bot token in the path, which is how the API authenticates", async () => {
    await getUpdates(0);

    expect(urlCalled()).toContain("/bottoken-123/");
  });

  it("should post to the method it was asked for", async () => {
    await getUpdates(0);

    expect(urlCalled()).toContain("/getUpdates");
  });

  it("should post, so a long payload is not capped by the url length", async () => {
    await getUpdates(0);

    expect(fetchSpy.mock.calls[0]?.[1]?.method).toBe("POST");
  });

  it("should send the payload as JSON", async () => {
    await getUpdates(0);

    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toEqual({ "content-type": "application/json" });
  });

  it("should ask only for the two update kinds the bot handles", async () => {
    await getUpdates(0);

    expect(payloadSent()["allowed_updates"]).toEqual(["message", "callback_query"]);
  });

  it("should pass the offset on, or every poll would replay the same updates", async () => {
    await getUpdates(42);

    expect(payloadSent()["offset"]).toBe(42);
  });

  it("should hold the poll open, which is what makes it a long poll", async () => {
    await getUpdates(0);

    expect(payloadSent()["timeout"]).toBe(50);
  });

  it("should hand the envelope back as it arrived", async () => {
    fetchSpy.mockResolvedValue(answering({ ok: true, result: [{ update_id: 7 }] }));

    await expect(getUpdates(0)).resolves.toEqual({ ok: true, result: [{ update_id: 7 }] });
  });

  it("should hand a refusal back with its code and reason, which the caller logs", async () => {
    fetchSpy.mockResolvedValue(answering({ ok: false, error_code: 409, description: "conflict" }));

    await expect(getUpdates(0)).resolves.toMatchObject({
      ok: false,
      error_code: 409,
      description: "conflict",
    });
  });

  it("should read a body with no ok field as a refusal rather than a success", async () => {
    fetchSpy.mockResolvedValue(answering({ result: [] }));

    await expect(getUpdates(0)).resolves.toMatchObject({ ok: false });
  });

  it("should read an ok that is not a boolean as a refusal", async () => {
    fetchSpy.mockResolvedValue(answering({ ok: "yes" }));

    await expect(getUpdates(0)).resolves.toMatchObject({ ok: false });
  });

  it("should drop an error_code that is not a number rather than pass it on", async () => {
    fetchSpy.mockResolvedValue(answering({ ok: false, error_code: "429" }));

    await expect(getUpdates(0)).resolves.toMatchObject({ error_code: undefined });
  });

  it("should name the status when a gateway answers with a page instead of JSON", async () => {
    fetchSpy.mockResolvedValue(answeringWith(502, "<html><body>Bad Gateway</body></html>"));

    await expect(getUpdates(0)).rejects.toThrow("HTTP 502");
  });

  it("should quote the page it could not parse, so the log says who answered", async () => {
    fetchSpy.mockResolvedValue(answeringWith(502, "<html><body>Bad Gateway</body></html>"));

    await expect(getUpdates(0)).rejects.toThrow("Bad Gateway");
  });

  it("should name the method that got the unparseable answer", async () => {
    fetchSpy.mockResolvedValue(answeringWith(502, "nginx"));

    await expect(getUpdates(0)).rejects.toThrow("getUpdates");
  });
});

describe("how the client is built", () => {
  const rebuilt = async (env: Record<string, string | undefined>) => {
    vi.resetModules();

    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }

    return import("#shared/telegram/telegram-client.ts");
  };

  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockResolvedValue(answering({ ok: true }));
  });

  it("should take the token from TELEGRAM_BOT_TOKEN", async () => {
    const client = await rebuilt({ TELEGRAM_BOT_TOKEN: "other-token" });
    await client.getUpdates(0);

    expect(urlCalled()).toContain("/botother-token/");
  });

  it("should build a tokenless url rather than the string undefined when it is unset", async () => {
    const client = await rebuilt({ TELEGRAM_BOT_TOKEN: undefined });
    await client.getUpdates(0);

    expect(urlCalled()).toContain("/bot/getUpdates");
  });

  it("should take the chat from TELEGRAM_CHAT_ID", async () => {
    const client = await rebuilt({ TELEGRAM_CHAT_ID: "-100999" });

    expect(client.CHAT_ID).toBe("-100999");
  });

  it("should report an empty chat rather than undefined when it is unset", async () => {
    const client = await rebuilt({ TELEGRAM_CHAT_ID: undefined });

    expect(client.CHAT_ID).toBe("");
  });

  it("should leave the environment as it found it for the rest of the file", async () => {
    await rebuilt({ TELEGRAM_BOT_TOKEN: "token-123", TELEGRAM_CHAT_ID: "-100777" });

    expect(process.env["TELEGRAM_CHAT_ID"]).toBe("-100777");
  });
});

describe("sendTelegram()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockResolvedValue(answering({ ok: true }));
  });

  it("should send to the configured chat", async () => {
    await sendTelegram("hello");

    expect(payloadSent()["chat_id"]).toBe("-100777");
  });

  it("should send through the method that posts a new message", async () => {
    await sendTelegram("hello");

    expect(urlCalled()).toContain("/sendMessage");
  });

  it("should send the text it was given", async () => {
    await sendTelegram("hello");

    expect(payloadSent()["text"]).toBe("hello");
  });

  it("should cut a message Telegram would reject for length", async () => {
    await sendTelegram("x".repeat(9000));

    expect(String(payloadSent()["text"])).toHaveLength(TEXT_LIMIT);
  });

  it("should cut before an emoji rather than through it, since half a pair is not a character", async () => {
    await sendTelegram(`${"x".repeat(TEXT_LIMIT - 1)}\u{1f680}`);

    expect(String(payloadSent()["text"])).toHaveLength(TEXT_LIMIT - 1);
  });

  it("should leave link previews off, since a job link would dominate the message", async () => {
    await sendTelegram("hello");

    expect(payloadSent()["disable_web_page_preview"]).toBe(true);
  });

  it("should attach a keyboard when one is given", async () => {
    await sendTelegram("hello", { reply_markup: { inline_keyboard: [] } });

    expect(payloadSent()["reply_markup"]).toEqual({ inline_keyboard: [] });
  });

  it("should send no keyboard field at all when there is none", async () => {
    await sendTelegram("hello");

    expect(payloadSent()).not.toHaveProperty("reply_markup");
  });

  it("should throw when Telegram refuses, because a refusal resolves rather than throws", async () => {
    fetchSpy.mockResolvedValue(answering({ ok: false, error_code: 403, description: "blocked" }));

    await expect(sendTelegram("hello")).rejects.toThrow("sendMessage failed");
  });

  it("should quote the refusal, so the log says why", async () => {
    fetchSpy.mockResolvedValue(answering({ ok: false, description: "bot was blocked" }));

    await expect(sendTelegram("hello")).rejects.toThrow("bot was blocked");
  });
});

describe("the other Bot API calls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockResolvedValue(answering({ ok: true }));
  });

  it("should answer a callback by its id", async () => {
    await answerCallback("cb-1", "Done");

    expect(payloadSent()).toEqual({ callback_query_id: "cb-1", text: "Done" });
  });

  it("should answer a callback through the method that shows a toast", async () => {
    await answerCallback("cb-1", "Done");

    expect(urlCalled()).toContain("/answerCallbackQuery");
  });

  it("should edit a message in its own chat", async () => {
    await editMessageText(-100777, 55, "new text");

    expect(payloadSent()).toMatchObject({ chat_id: -100777, message_id: 55, text: "new text" });
  });

  it("should edit through the method that replaces text", async () => {
    await editMessageText(-100777, 55, "new text");

    expect(urlCalled()).toContain("/editMessageText");
  });

  it("should keep link previews off on an edit too", async () => {
    await editMessageText(-100777, 55, "new text");

    expect(payloadSent()["disable_web_page_preview"]).toBe(true);
  });

  it("should register commands through the menu method", async () => {
    await setBotCommands([]);

    expect(urlCalled()).toContain("/setMyCommands");
  });

  it("should cut an edited message to the same limit as a sent one", async () => {
    await editMessageText(-100777, 55, "x".repeat(9000));

    expect(String(payloadSent()["text"])).toHaveLength(TEXT_LIMIT);
  });

  it("should register the command menu it was given", async () => {
    await setBotCommands([{ command: "review", description: "Show the cards" }]);

    expect(payloadSent()["commands"]).toEqual([
      { command: "review", description: "Show the cards" },
    ]);
  });
});

describe("where the client points", () => {
  const clientPointedAt = async (
    root: string | undefined
  ): Promise<{ url: string; warnings: string[] }> => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv("TELEGRAM_API_ROOT", root);

    const logger = new LoggerStub();
    vi.doMock("#shared/logging/logger.ts", () => logger.module);

    const client = await import("#shared/telegram/telegram-client.ts");
    fetchSpy.mockClear();
    fetchSpy.mockResolvedValue(answering({ ok: true, result: [] }));
    await client.getUpdates(0);

    return {
      url: fetchSpy.mock.calls[0]?.[0] ?? "",
      warnings: logger.warnSpy.mock.calls.map(([line]) => line),
    };
  };

  it("should talk to Telegram when nothing says otherwise", async () => {
    const pointed = await clientPointedAt(undefined);

    expect(pointed.url).toContain("https://api.telegram.org/bot");
  });

  it("should say nothing about a run that goes to Telegram", async () => {
    const pointed = await clientPointedAt(undefined);

    expect(pointed.warnings).toEqual([]);
  });

  it("should talk to the Bot API server it was pointed at", async () => {
    const pointed = await clientPointedAt("http://127.0.0.1:8099");

    expect(pointed.url).toContain("http://127.0.0.1:8099/bot");
  });

  it("should warn about a run that does not go to Telegram, so it cannot hide", async () => {
    const pointed = await clientPointedAt("http://127.0.0.1:8099");

    expect(pointed.warnings).toEqual(["talking to http://127.0.0.1:8099, not Telegram"]);
  });
});
