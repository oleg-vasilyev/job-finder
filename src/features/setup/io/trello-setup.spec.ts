import { beforeEach, describe, expect, it, vi } from "vitest";
import { Reach } from "#setup/domain/setup-states.ts";


const fetchSpy = vi.fn();

vi.stubGlobal("fetch", (url: URL, options: unknown) => fetchSpy(url, options));

const { addMissingColumns, checkCredentials, createBoard, readBoard } = await import(
  "#setup/io/trello-setup.ts"
);

const CREDENTIALS = { key: "the-key", token: "the-token" };

const answers = (body: unknown, ok = true): unknown => ({
  ok,
  status: ok ? 200 : 401,
  json: () => Promise.resolve(body),
  text: () => Promise.resolve("invalid key"),
});

const urlAt = (call: number): URL => fetchSpy.mock.calls[call]?.[0] as URL;

describe("checkCredentials()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchSpy.mockResolvedValue(answers({ username: "someone" }));
  });

  it("should ask Trello who the credentials belong to", async () => {
    await checkCredentials(CREDENTIALS);

    expect(urlAt(0).pathname).toBe("/1/members/me");
  });

  it("should carry the key and the token as query parameters", async () => {
    await checkCredentials(CREDENTIALS);

    expect([urlAt(0).searchParams.get("key"), urlAt(0).searchParams.get("token")]).toEqual([
      "the-key",
      "the-token",
    ]);
  });

  it("should ask only for the field it needs to prove the call worked", async () => {
    await checkCredentials(CREDENTIALS);

    expect(urlAt(0).searchParams.get("fields")).toBe("username");
  });

  it("should only read, never write", async () => {
    await checkCredentials(CREDENTIALS);

    expect(fetchSpy.mock.calls[0]?.[1]).toBeUndefined();
  });

  it("should accept credentials Trello answered for", async () => {
    expect(await checkCredentials(CREDENTIALS)).toBe(Reach.Accepted);
  });

  it("should report a refusal rather than throw", async () => {
    fetchSpy.mockResolvedValue(answers({}, false));

    expect(await checkCredentials(CREDENTIALS)).toBe(Reach.Rejected);
  });

  it("should tell a network failure apart from a refusal, which is what saves the .env", async () => {
    fetchSpy.mockRejectedValue(new Error("fetch failed"));

    expect(await checkCredentials(CREDENTIALS)).toBe(Reach.Unreachable);
  });
});

describe("createBoard()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchSpy.mockResolvedValue(answers({ id: "board-1" }));
  });

  it("should create the board with a POST", async () => {
    await createBoard(CREDENTIALS, "Job Finder");

    expect(fetchSpy.mock.calls[0]?.[1]).toEqual({ method: "POST" });
  });

  it("should name the board as asked", async () => {
    await createBoard(CREDENTIALS, "Job Finder");

    expect(urlAt(0).searchParams.get("name")).toBe("Job Finder");
  });

  it("should refuse Trello's default columns, since setup makes its own", async () => {
    await createBoard(CREDENTIALS, "Job Finder");

    expect(urlAt(0).searchParams.get("defaultLists")).toBe("false");
  });

  it("should hand back the id of the board it made", async () => {
    expect(await createBoard(CREDENTIALS, "Job Finder")).toBe("board-1");
  });

  it("should let a refusal escape, so the step can report it", async () => {
    fetchSpy.mockResolvedValue(answers({}, false));

    await expect(createBoard(CREDENTIALS, "Job Finder")).rejects.toThrow("Trello POST /boards");
  });
});

describe("readBoard()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchSpy.mockResolvedValue(
      answers({ name: "Job Finder", shortUrl: "https://trello.com/b/abc" })
    );
  });

  it("should read the board it was given", async () => {
    await readBoard(CREDENTIALS, "board-1");

    expect(urlAt(0).pathname).toBe("/1/boards/board-1");
  });

  it("should ask only for what the wizard prints", async () => {
    await readBoard(CREDENTIALS, "board-1");

    expect(urlAt(0).searchParams.get("fields")).toBe("name,shortUrl");
  });

  it("should hand back the board's name and link", async () => {
    expect(await readBoard(CREDENTIALS, "board-1")).toEqual({
      name: "Job Finder",
      shortUrl: "https://trello.com/b/abc",
    });
  });
});

describe("addMissingColumns()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchSpy.mockResolvedValue(answers([]));
  });

  it("should read the board's open columns", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", []);

    expect(urlAt(0).pathname).toBe("/1/boards/board-1/lists");
  });

  it("should ignore columns that were archived", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", []);

    expect(urlAt(0).searchParams.get("filter")).toBe("open");
  });

  it("should create a column the board does not have", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox"]);

    expect(urlAt(1).searchParams.get("name")).toBe("Inbox");
  });

  it("should create a column through the lists endpoint", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox"]);

    expect(urlAt(1).pathname).toBe("/1/lists");
  });

  it("should create it with a POST", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox"]);

    expect(fetchSpy.mock.calls[1]?.[1]).toEqual({ method: "POST" });
  });

  it("should create it on the board it was given", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox"]);

    expect(urlAt(1).searchParams.get("idBoard")).toBe("board-1");
  });

  it("should append it rather than push the existing ones along", async () => {
    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox"]);

    expect(urlAt(1).searchParams.get("pos")).toBe("bottom");
  });

  it("should leave a column the board already has alone", async () => {
    fetchSpy.mockResolvedValue(answers([{ name: "Inbox" }]));

    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox"]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("should create only what is missing", async () => {
    fetchSpy.mockResolvedValueOnce(answers([{ name: "Inbox" }]));
    fetchSpy.mockResolvedValue(answers({}));

    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox", "Review"]);

    expect(urlAt(1).searchParams.get("name")).toBe("Review");
  });

  it("should create the columns in the order it was given them", async () => {
    fetchSpy.mockResolvedValueOnce(answers([]));
    fetchSpy.mockResolvedValue(answers({}));

    await addMissingColumns(CREDENTIALS, "board-1", ["Inbox", "Review"]);

    expect([
      urlAt(1).searchParams.get("name"),
      urlAt(2).searchParams.get("name"),
    ]).toEqual(["Inbox", "Review"]);
  });
});
