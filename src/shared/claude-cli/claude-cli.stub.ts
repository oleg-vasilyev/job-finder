import { vi } from "vitest";


type ClaudeCliModule = typeof import("#shared/claude-cli/claude-cli.ts");

export class ClaudeCliStub {
  public askClaudeSpy = vi.fn<ClaudeCliModule["askClaude"]>();

  public readonly module: ClaudeCliModule;

  public constructor() {
    this.askClaudeSpy.mockReturnValue("");

    this.module = {
      askClaude: (prompt, model, effort) => this.askClaudeSpy(prompt, model, effort),
    };
  }

  public promptGiven(): string | undefined {
    return this.askClaudeSpy.mock.calls[0]?.[0];
  }

  public modelGiven(): string | undefined {
    return this.askClaudeSpy.mock.calls[0]?.[1];
  }

  public effortGiven(): string | null | undefined {
    return this.askClaudeSpy.mock.calls[0]?.[2];
  }
}
