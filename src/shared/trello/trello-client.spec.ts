import { beforeEach, describe, expect, it, vi } from "vitest";


process.env["TRELLO_API_KEY"] = "key-123";
process.env["TRELLO_TOKEN"] = "token-456";
process.env["TRELLO_BOARD_ID"] = "board-789";

const fetchSpy = vi.fn<(url: URL, init?: RequestInit) => Promise<Response>>();

const readFileSyncSpy = vi.fn<(path: string) => Buffer>();

vi.stubGlobal("fetch", (url: URL, init?: RequestInit) => fetchSpy(url, init));

vi.mock("node:fs", () => ({ readFileSync: (path: string) => readFileSyncSpy(path) }));

const { boardId, boardUrl, listIdByName, trello, trelloAttachFile } = await import(
  "#shared/trello/trello-client.ts"
);

const answering = (body: unknown, ok = true, status = 200): Response =>
  ({
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }) as unknown as Response;

const urlCalled = (): URL => fetchSpy.mock.calls[0]![0];

describe("the Trello client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockResolvedValue(answering({}));
  });

  it("should read the board it works on out of the environment", () => {
    expect(boardId).toBe("board-789");
  });

  it("should build the board's own link, which the digest sends to the user", () => {
    expect(boardUrl).toBe("https://trello.com/b/board-789");
  });

  it("should call the v1 API under the path it was given", async () => {
    await trello("/cards/abc");

    expect(urlCalled().href).toContain("https://api.trello.com/1/cards/abc");
  });

  it("should sign every call with the key and the token", async () => {
    await trello("/cards/abc");

    expect(urlCalled().searchParams.get("key")).toBe("key-123");
    expect(urlCalled().searchParams.get("token")).toBe("token-456");
  });

  it("should read with GET when no method is named", async () => {
    await trello("/cards/abc");

    expect(fetchSpy.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("should send no body and no content type on a read", async () => {
    await trello("/cards/abc");

    expect(fetchSpy.mock.calls[0]?.[1]?.body).toBeUndefined();
    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toBeUndefined();
  });

  it("should send a write as JSON under the method it was given", async () => {
    await trello("/cards/abc", "PUT", { idList: "list-1" });

    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idList: "list-1" }),
    });
  });

  it("should return the parsed reply", async () => {
    fetchSpy.mockResolvedValue(answering({ id: "card-1" }));

    await expect(trello("/cards/abc")).resolves.toEqual({ id: "card-1" });
  });

  it("should throw on a refusal, naming the method and the path", async () => {
    fetchSpy.mockResolvedValue(answering({ message: "nope" }, false, 401));

    await expect(trello("/cards/abc")).rejects.toThrow("Trello GET /cards/abc");
  });

  it("should include the status in that failure", async () => {
    fetchSpy.mockResolvedValue(answering({ message: "nope" }, false, 401));

    await expect(trello("/cards/abc")).rejects.toThrow("401");
  });
});

// The credentials are read when the module is first imported, so these have to
// rebuild it — a spec that imports once never exercises those lines again.
describe("how the client is built", () => {
  const rebuiltWithout = async (key: string) => {
    vi.resetModules();
    const saved = process.env[key];
    delete process.env[key];

    try {
      return await import("#shared/trello/trello-client.ts");
    } finally {
      process.env[key] = saved;
    }
  };

  it("should refuse to start without the API key, naming it", async () => {
    await expect(rebuiltWithout("TRELLO_API_KEY")).rejects.toThrow("TRELLO_API_KEY");
  });

  it("should refuse to start without the token, naming it", async () => {
    await expect(rebuiltWithout("TRELLO_TOKEN")).rejects.toThrow("TRELLO_TOKEN");
  });

  it("should refuse to start without the board id, naming it", async () => {
    await expect(rebuiltWithout("TRELLO_BOARD_ID")).rejects.toThrow("TRELLO_BOARD_ID");
  });
});

describe("listIdByName()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should find the list whose name matches exactly", async () => {
    fetchSpy.mockResolvedValue(
      answering([
        { id: "list-1", name: "Inbox" },
        { id: "list-2", name: "Review" },
      ])
    );

    await expect(listIdByName("Review")).resolves.toBe("list-2");
  });

  it("should ask the configured board for its lists", async () => {
    fetchSpy.mockResolvedValue(answering([{ id: "list-1", name: "Inbox" }]));

    await listIdByName("Inbox");

    expect(urlCalled().pathname).toBe("/1/boards/board-789/lists");
  });

  it("should refuse a column the board does not have, rather than return nothing", async () => {
    fetchSpy.mockResolvedValue(answering([{ id: "list-1", name: "Inbox" }]));

    await expect(listIdByName("Offer")).rejects.toThrow('"Offer" not found');
  });

  it("should not match a column by prefix, which would file cards in the wrong list", async () => {
    fetchSpy.mockResolvedValue(answering([{ id: "list-1", name: "Ready to approve" }]));

    await expect(listIdByName("Ready")).rejects.toThrow("not found");
  });
});

describe("trelloAttachFile()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readFileSyncSpy.mockReturnValue(Buffer.from("pdf bytes"));
    fetchSpy.mockResolvedValue(answering({}));
  });

  it("should post to the card's attachment endpoint", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    expect(urlCalled().pathname).toBe("/1/cards/card-1/attachments");
  });

  it("should sign the upload the same way as every other call", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    expect(urlCalled().searchParams.get("key")).toBe("key-123");
    expect(urlCalled().searchParams.get("token")).toBe("token-456");
  });

  it("should upload rather than read", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    expect(fetchSpy.mock.calls[0]?.[1]?.method).toBe("POST");
  });

  it("should declare the file's type, or Trello shows it as an unknown blob", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    const form = fetchSpy.mock.calls[0]?.[1]?.body as FormData;

    expect((form.get("file") as File).type).toBe("application/pdf");
  });

  it("should read the file it was pointed at", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    expect(readFileSyncSpy).toHaveBeenCalledWith("/tmp/cv.pdf");
  });

  it("should upload it under its own basename, which is what Trello shows", async () => {
    await trelloAttachFile("card-1", "/tmp/packages/1-acme/cv.pdf", "application/pdf");

    const form = fetchSpy.mock.calls[0]?.[1]?.body as FormData;

    expect((form.get("file") as File).name).toBe("cv.pdf");
  });

  it("should throw when the upload is refused", async () => {
    fetchSpy.mockResolvedValue(answering({ message: "too big" }, false, 413));

    await expect(trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf")).rejects.toThrow(
      "Trello attach: 413"
    );
  });
});
