import { vi } from "vitest";


type BoardModule = typeof import("#board/board.ts");

const NOTHING = 0;

export class BoardStub {
  public syncBoardSpy = vi.fn<BoardModule["syncBoard"]>();

  public readonly module: BoardModule;

  public constructor() {
    this.syncBoardSpy.mockResolvedValue({ boarded: [], failed: NOTHING });

    this.module = { syncBoard: () => this.syncBoardSpy() };
  }
}
