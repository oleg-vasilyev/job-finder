import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";


const trello = new TrelloClientStub();

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

const { listIdByName, readBoardLists, requireListId } = await import(
  "#shared/trello/board-lists.ts"
);


const lists = [
  { id: "list-1", name: "Inbox" },
  { id: "list-2", name: "Review" },
  { id: "list-3", name: "Ready to approve" },
];

describe("requireListId()", () => {
  it("should find a column by its name", () => {
    expect(requireListId(lists, "Review")).toBe("list-2");
  });

  it("should find the first column", () => {
    expect(requireListId(lists, "Inbox")).toBe("list-1");
  });

  it("should find the last column", () => {
    expect(requireListId(lists, "Ready to approve")).toBe("list-3");
  });

  it("should refuse a column the board does not have", () => {
    expect(() => requireListId(lists, "Offer")).toThrow(
      'Trello list "Offer" not found on board'
    );
  });

  it("should refuse when the board has no columns at all", () => {
    expect(() => requireListId([], "Inbox")).toThrow('Trello list "Inbox" not found on board');
  });

  it("should match the name exactly, since a near miss files the card wrongly", () => {
    expect(() => requireListId(lists, "inbox")).toThrow();
  });

  it("should take the first of two columns sharing a name", () => {
    const duplicated = [
      { id: "list-1", name: "Inbox" },
      { id: "list-9", name: "Inbox" },
    ];

    expect(requireListId(duplicated, "Inbox")).toBe("list-1");
  });
});

describe("readBoardLists()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    trello.trelloSpy.mockResolvedValue(lists);
  });

  it("should ask the configured board for its lists", async () => {
    await readBoardLists();

    expect(trello.pathsCalled()).toEqual(["/boards/board-789/lists"]);
  });

  it("should read rather than write", async () => {
    await readBoardLists();

    expect(trello.trelloSpy.mock.calls[0]?.[1]).toBe("GET");
  });

  it("should hand back the columns it was given", async () => {
    expect(await readBoardLists()).toEqual(lists);
  });

  it("should read a column with no name as an empty one rather than undefined", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "list-1" }]);

    expect(await readBoardLists()).toEqual([{ id: "list-1", name: "" }]);
  });

  it("should read an answer that is not a list of columns as no columns", async () => {
    trello.trelloSpy.mockResolvedValue({ message: "unauthorized" });

    expect(await readBoardLists()).toEqual([]);
  });
});

describe("listIdByName()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    trello.trelloSpy.mockResolvedValue(lists);
  });

  it("should find the list whose name matches exactly", async () => {
    await expect(listIdByName("Review")).resolves.toBe("list-2");
  });

  it("should refuse a column the board does not have, rather than return nothing", async () => {
    await expect(listIdByName("Offer")).rejects.toThrow('"Offer" not found on board');
  });

  it("should not match a column by prefix, which would file cards in the wrong list", async () => {
    await expect(listIdByName("Ready")).rejects.toThrow("not found on board");
  });
});
