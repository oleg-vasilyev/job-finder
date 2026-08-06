import { vi } from "vitest";


type EnrichModule = typeof import("#sources/io/enrich.ts");

const NOTHING = 0;

export class EnrichStub {
  public enrichNewSpy = vi.fn<EnrichModule["enrichNew"]>();

  public readonly module: EnrichModule;

  public constructor() {
    this.enrichNewSpy.mockResolvedValue(NOTHING);

    this.module = { enrichNew: (limit) => this.enrichNewSpy(limit) };
  }
}
