import { vi } from "vitest";


type HtmlLinksModule = typeof import("#shared/text/html-links.ts");

export class HtmlLinksStub {
  public htmlLinkSpy = vi.fn<HtmlLinksModule["htmlLink"]>();

  public linkedHtmlSpy = vi.fn<HtmlLinksModule["linkedHtml"]>();

  public readonly module: HtmlLinksModule;

  public constructor() {
    this.reset();

    this.module = {
      htmlLink: (url, text) => this.htmlLinkSpy(url, text),
      linkedHtml: (text) => this.linkedHtmlSpy(text),
    };
  }

  public reset(): void {
    this.htmlLinkSpy.mockImplementation((url, text) => `[${text}](${url})`);
    this.linkedHtmlSpy.mockImplementation((text) => `{${text}}`);
  }
}
