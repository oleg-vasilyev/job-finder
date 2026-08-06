import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchRetryStub } from "#shared/http/fetch-retry.stub.ts";


process.env["TRELLO_API_KEY"] = "key-123";
process.env["TRELLO_TOKEN"] = "token-456";
process.env["TRELLO_BOARD_ID"] = "board-789";

const http = new FetchRetryStub();

const readFileSyncSpy = vi.fn<(path: string) => Buffer>();

vi.mock("#shared/http/fetch-retry.ts", () => http.module);

vi.mock("node:fs", () => ({ readFileSync: (path: string) => readFileSyncSpy(path) }));

const { boardId, boardUrl, listIdByName, trello, trelloAttachFile } = await import(
  "#shared/trello/trello-client.ts"
);

const urlCalled = (): URL => new URL(http.fetchWithRetrySpy.mock.calls[0]![0]);

const initCalled = (): RequestInit => http.fetchWithRetrySpy.mock.calls[0]![1]!;

const labelCalled = (): string => http.fetchWithRetrySpy.mock.calls[0]![2]!;

describe("the Trello client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    http.answers({});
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

    expect(initCalled().method).toBe("GET");
  });

  it("should send no body and no content type on a read", async () => {
    await trello("/cards/abc");

    expect(initCalled().body).toBeUndefined();
    expect(initCalled().headers).toBeUndefined();
  });

  it("should send a write as JSON under the method it was given", async () => {
    await trello("/cards/abc", "PUT", { idList: "list-1" });

    expect(initCalled()).toMatchObject({
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idList: "list-1" }),
    });
  });

  it("should return the parsed reply", async () => {
    http.answers({ id: "card-1" });

    await expect(trello("/cards/abc")).resolves.toEqual({ id: "card-1" });
  });

  it("should go through the retrying fetch rather than call the network itself", async () => {
    await trello("/cards/abc");

    expect(http.fetchWithRetrySpy).toHaveBeenCalledOnce();
  });

  it("should label the call by method and path, keeping the signed url out of the log", async () => {
    await trello("/cards/abc", "PUT", { idList: "list-1" });

    expect(labelCalled()).toBe("Trello PUT /cards/abc");
  });

  it("should keep the key and the token out of that label", async () => {
    await trello("/cards/abc");

    expect(labelCalled()).not.toContain("key-123");
    expect(labelCalled()).not.toContain("token-456");
  });

  it("should let a refusal through rather than swallow it", async () => {
    http.fetchWithRetrySpy.mockRejectedValue(new Error("HTTP 401 for Trello GET /cards/abc: nope"));

    await expect(trello("/cards/abc")).rejects.toThrow("Trello GET /cards/abc");
  });
});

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
    http.answers([
      { id: "list-1", name: "Inbox" },
      { id: "list-2", name: "Review" },
    ]);

    await expect(listIdByName("Review")).resolves.toBe("list-2");
  });

  it("should ask the configured board for its lists", async () => {
    http.answers([{ id: "list-1", name: "Inbox" }]);

    await listIdByName("Inbox");

    expect(urlCalled().pathname).toBe("/1/boards/board-789/lists");
  });

  it("should refuse a column the board does not have, rather than return nothing", async () => {
    http.answers([{ id: "list-1", name: "Inbox" }]);

    await expect(listIdByName("Offer")).rejects.toThrow('"Offer" not found');
  });

  it("should not match a column by prefix, which would file cards in the wrong list", async () => {
    http.answers([{ id: "list-1", name: "Ready to approve" }]);

    await expect(listIdByName("Ready")).rejects.toThrow("not found");
  });
});

describe("trelloAttachFile()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readFileSyncSpy.mockReturnValue(Buffer.from("pdf bytes"));
    http.answers({});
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

    expect(initCalled().method).toBe("POST");
  });

  it("should declare the file's type, or Trello shows it as an unknown blob", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    const form = initCalled().body as FormData;

    expect((form.get("file") as File).type).toBe("application/pdf");
  });

  it("should read the file it was pointed at", async () => {
    await trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf");

    expect(readFileSyncSpy).toHaveBeenCalledWith("/tmp/cv.pdf");
  });

  it("should upload it under its own basename, which is what Trello shows", async () => {
    await trelloAttachFile("card-1", "/tmp/packages/1-acme/cv.pdf", "application/pdf");

    const form = initCalled().body as FormData;

    expect((form.get("file") as File).name).toBe("cv.pdf");
  });

  it("should label the upload by the file, so a refusal names what failed", async () => {
    await trelloAttachFile("card-1", "/tmp/packages/1-acme/cv.pdf", "application/pdf");

    expect(labelCalled()).toBe("Trello attach cv.pdf");
  });

  it("should throw when the upload is refused", async () => {
    http.fetchWithRetrySpy.mockRejectedValue(new Error("HTTP 413 for Trello attach cv.pdf: too big"));

    await expect(trelloAttachFile("card-1", "/tmp/cv.pdf", "application/pdf")).rejects.toThrow(
      "413"
    );
  });
});
