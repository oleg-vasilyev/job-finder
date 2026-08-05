import { vi } from "vitest";


type JsonReplyModule = typeof import("#shared/claude-cli/json-reply.ts");

export class JsonReplyStub {
  public parseJsonReplySpy = vi.fn<JsonReplyModule["parseJsonReply"]>();

  public readonly module: JsonReplyModule;

  public constructor() {
    this.parseJsonReplySpy.mockReturnValue({});

    this.module = {
      parseJsonReply: (reply) => this.parseJsonReplySpy(reply),
    };
  }
}
