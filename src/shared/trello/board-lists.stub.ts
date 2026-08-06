import { vi } from "vitest";


type BoardListsModule = typeof import("#shared/trello/board-lists.ts");

export class BoardListsStub {
  public readBoardListsSpy = vi.fn<BoardListsModule["readBoardLists"]>();
  public requireListIdSpy = vi.fn<BoardListsModule["requireListId"]>();
  public listIdByNameSpy = vi.fn<BoardListsModule["listIdByName"]>();

  public readonly module: BoardListsModule;

  public constructor() {
    this.readBoardListsSpy.mockResolvedValue([]);
    this.requireListIdSpy.mockReturnValue("list-1");
    this.listIdByNameSpy.mockResolvedValue("list-1");

    this.module = {
      readBoardLists: () => this.readBoardListsSpy(),
      requireListId: (lists, name) => this.requireListIdSpy(lists, name),
      listIdByName: (name) => this.listIdByNameSpy(name),
    };
  }

  public namesLookedUp(): string[] {
    return this.listIdByNameSpy.mock.calls.map(([name]) => name);
  }
}
