import { vi } from "vitest";


type FetchRetryModule = typeof import("#shared/http/fetch-retry.ts");

export class FetchRetryStub {
  public fetchJsonSpy = vi.fn<FetchRetryModule["fetchJson"]>();
  public fetchTextSpy = vi.fn<FetchRetryModule["fetchText"]>();
  public fetchWithRetrySpy = vi.fn<FetchRetryModule["fetchWithRetry"]>();

  public readonly module: FetchRetryModule;

  private body: unknown = {};

  public constructor() {
    this.fetchJsonSpy.mockResolvedValue({});
    this.fetchTextSpy.mockResolvedValue("");
    this.answers({});

    this.module = {
      fetchJson: (url) => this.fetchJsonSpy(url),
      fetchText: (url) => this.fetchTextSpy(url),
      fetchWithRetry: (url, init, label) => this.fetchWithRetrySpy(url, init, label),
    };
  }

  public urlsFetched(): string[] {
    return [
      ...this.fetchJsonSpy.mock.calls.map(([url]) => url),
      ...this.fetchTextSpy.mock.calls.map(([url]) => url),
      ...this.fetchWithRetrySpy.mock.calls.map(([url]) => url),
    ];
  }

  public answers(body: unknown): void {
    this.body = body;
    this.fetchWithRetrySpy.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(this.body)))
    );
  }
}
