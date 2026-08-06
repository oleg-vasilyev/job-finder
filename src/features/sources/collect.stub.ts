import { vi } from "vitest";


type CollectModule = typeof import("#sources/collect.ts");

const NOTHING = 0;

export class CollectStub {
  public collectAllSpy = vi.fn<CollectModule["collectAll"]>();

  public readonly module: CollectModule;

  public constructor() {
    this.collectAllSpy.mockResolvedValue({
      fetched: NOTHING,
      relevant: NOTHING,
      added: NOTHING,
      failedSources: NOTHING,
      unstorable: NOTHING,
    });

    this.module = {
      collectAll: (sources, titleFilter) => this.collectAllSpy(sources, titleFilter),
    };
  }
}
