import { vi } from "vitest";


type FetchRetryModule = typeof import("#shared/http/fetch-retry.ts");

export class FetchRetryStub {
  public fetchJsonSpy = vi.fn<FetchRetryModule["fetchJson"]>();
  public fetchTextSpy = vi.fn<FetchRetryModule["fetchText"]>();

  public readonly module: FetchRetryModule;

  public constructor() {
    this.fetchJsonSpy.mockResolvedValue({});
    this.fetchTextSpy.mockResolvedValue("");

    this.module = {
      fetchJson: (url) => this.fetchJsonSpy(url),
      fetchText: (url) => this.fetchTextSpy(url),
    };
  }

  public urlsFetched(): string[] {
    return [
      ...this.fetchJsonSpy.mock.calls.map(([url]) => url),
      ...this.fetchTextSpy.mock.calls.map(([url]) => url),
    ];
  }
}
