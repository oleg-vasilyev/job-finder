import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import { BoardListsStub } from "#shared/trello/board-lists.stub.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const trello = new TrelloClientStub();
const boardLists = new BoardListsStub();

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#shared/trello/board-lists.ts", () => boardLists.module);

const { moveCard } = await import("#bot/io/chat/card-moves.ts");

const job = (fields: Partial<JobRecord> = {}): JobRecord =>
  ({ id: 7, title: "Senior Frontend Engineer", company: "Acme", trello_card_id: "card-1", ...fields }) as JobRecord;

describe("moveCard()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    boardLists.listIdByNameSpy.mockResolvedValue("list-2");
    trello.trelloSpy.mockResolvedValue({});
  });

  it("should look the column up by name", async () => {
    await moveCard(job(), "Applied");

    expect(boardLists.listIdByNameSpy).toHaveBeenCalledWith("Applied");
  });

  it("should move the job's own card", async () => {
    await moveCard(job(), "Applied");

    expect(trello.trelloSpy.mock.calls[0]?.[0]).toBe("/cards/card-1");
  });

  it("should move it to the list id it looked up", async () => {
    await moveCard(job(), "Applied");

    expect(trello.trelloSpy.mock.calls[0]?.[2]).toEqual({ idList: "list-2" });
  });

  it("should move the card with a PUT", async () => {
    await moveCard(job(), "Applied");

    expect(trello.trelloSpy.mock.calls[0]?.[1]).toBe("PUT");
  });

  it("should do nothing for a job that has no card yet", async () => {
    await moveCard(job({ trello_card_id: null }), "Applied");

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should not even look up the column for a job with no card", async () => {
    await moveCard(job({ trello_card_id: null }), "Applied");

    expect(boardLists.listIdByNameSpy).not.toHaveBeenCalled();
  });
});
