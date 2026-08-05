import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";


const trello = new TrelloClientStub();

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

const { readBoardLists } = await import("#board/io/board-lists.ts");

describe("readBoardLists()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    trello.trelloSpy.mockResolvedValue([{ id: "list-1", name: "Inbox" }]);
  });

  it("should read the lists of the configured board", async () => {
    await readBoardLists();

    expect(trello.trelloSpy.mock.calls[0]?.[0]).toBe("/boards/board-789/lists");
  });

  it("should only read, never write", async () => {
    await readBoardLists();

    expect(trello.trelloSpy.mock.calls[0]?.[1]).toBe("GET");
  });

  it("should hand back the columns as Trello listed them", async () => {
    expect(await readBoardLists()).toEqual([{ id: "list-1", name: "Inbox" }]);
  });

  it("should ask once, not once per column", async () => {
    await readBoardLists();

    expect(trello.trelloSpy).toHaveBeenCalledTimes(1);
  });
});
