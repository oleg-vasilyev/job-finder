import { vi } from "vitest";


interface Page {
  goto: (url: string, options: unknown) => Promise<void>;
  waitForTimeout: (ms: number) => Promise<void>;
  evaluate: (inThePage: unknown, args: unknown) => Promise<unknown>;
}

interface Browser {
  newPage: (options: unknown) => Promise<Page>;
  close: () => Promise<void>;
}

export class PlaywrightStub {
  public launchSpy = vi.fn<(options: unknown) => Promise<Browser>>();
  public newPageSpy = vi.fn<(options: unknown) => void>();
  public gotoSpy = vi.fn<(url: string, options: unknown) => void>();
  public waitForTimeoutSpy = vi.fn<(ms: number) => void>();
  public evaluateSpy = vi.fn<(inThePage: unknown, args: unknown) => unknown>();
  public closeSpy = vi.fn<() => void>();

  public readonly module: { chromium: { launch: (options: unknown) => Promise<Browser> } };

  public constructor() {
    const page: Page = {
      goto: (url, options) => {
        this.gotoSpy(url, options);

        return Promise.resolve();
      },
      waitForTimeout: (ms) => {
        this.waitForTimeoutSpy(ms);

        return Promise.resolve();
      },
      evaluate: (inThePage, args) => Promise.resolve(this.evaluateSpy(inThePage, args)),
    };

    const browser: Browser = {
      newPage: (options) => {
        this.newPageSpy(options);

        return Promise.resolve(page);
      },
      close: () => {
        this.closeSpy();

        return Promise.resolve();
      },
    };

    this.launchSpy.mockResolvedValue(browser);
    this.evaluateSpy.mockReturnValue([]);

    this.module = { chromium: { launch: (options) => this.launchSpy(options) } };
  }

  public argsEvaluatedWith(): Record<string, unknown> {
    return (this.evaluateSpy.mock.calls[0]?.[1] ?? {}) as Record<string, unknown>;
  }
}
