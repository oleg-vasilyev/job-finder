import { vi } from "vitest";


type TrelloModule = typeof import("#shared/trello/trello-client.ts");

export class TrelloClientStub {
  public trelloSpy = vi.fn<TrelloModule["trello"]>();
  public trelloAttachFileSpy = vi.fn<TrelloModule["trelloAttachFile"]>();

  public readonly module: TrelloModule;

  public constructor() {
    this.trelloSpy.mockResolvedValue({});
    this.trelloAttachFileSpy.mockResolvedValue(undefined);

    this.module = {
      boardId: "board-789",
      boardUrl: "https://trello.com/b/board-789",
      trello: (path, method, body) => this.trelloSpy(path, method, body),
      trelloAttachFile: (cardId, filePath, mimeType) =>
        this.trelloAttachFileSpy(cardId, filePath, mimeType),
    };
  }

  public pathsCalled(): string[] {
    return this.trelloSpy.mock.calls.map(([path]) => path);
  }
}
