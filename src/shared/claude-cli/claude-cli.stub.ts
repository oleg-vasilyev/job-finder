import { vi } from "vitest";


type ClaudeCliModule = typeof import("#shared/claude-cli/claude-cli.ts");

export class ClaudeCliStub {
  public askClaudeSpy = vi.fn<ClaudeCliModule["askClaude"]>();

  public readonly module: ClaudeCliModule;

  public constructor() {
    this.askClaudeSpy.mockReturnValue("");

    this.module = {
      askClaude: (prompt, model) => this.askClaudeSpy(prompt, model),
    };
  }

  public promptGiven(): string | undefined {
    return this.askClaudeSpy.mock.calls[0]?.[0];
  }

  public modelGiven(): string | undefined {
    return this.askClaudeSpy.mock.calls[0]?.[1];
  }
}
