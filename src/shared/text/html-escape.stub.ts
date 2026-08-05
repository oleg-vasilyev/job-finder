import { vi } from "vitest";


type HtmlEscapeModule = typeof import("#shared/text/html-escape.ts");

export class HtmlEscapeStub {
  public escapeHtmlSpy = vi.fn<HtmlEscapeModule["escapeHtml"]>();

  public readonly module: HtmlEscapeModule;

  public constructor() {
    this.escapeHtmlSpy.mockImplementation((text) => text);

    this.module = {
      escapeHtml: (text) => this.escapeHtmlSpy(text),
    };
  }

  // Mark what the escaper touched instead of escaping it. A document assembled
  // from marked text shows which fields went through the escaper and which
  // reached the output raw — which is the bug worth catching.
  public mark(): void {
    this.escapeHtmlSpy.mockImplementation((text) => `«${text}»`);
  }

  public textsEscaped(): string[] {
    return this.escapeHtmlSpy.mock.calls.map(([text]) => text);
  }
}
