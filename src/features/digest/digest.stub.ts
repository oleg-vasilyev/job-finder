import { vi } from "vitest";


type DigestModule = typeof import("#digest/digest.ts");

export class DigestStub {
  public sendRunDigestSpy = vi.fn<DigestModule["sendRunDigest"]>();

  public readonly module: DigestModule;

  public constructor() {
    this.sendRunDigestSpy.mockResolvedValue(undefined);

    this.module = { sendRunDigest: (summary) => this.sendRunDigestSpy(summary) };
  }

  public summarySent(): Parameters<DigestModule["sendRunDigest"]>[0] | undefined {
    return this.sendRunDigestSpy.mock.calls[0]?.[0];
  }
}
