import { vi } from "vitest";


type ChromePdfModule = typeof import("#shared/chrome-pdf/chrome-pdf.ts");

export class ChromePdfStub {
  public htmlToPdfSpy = vi.fn<ChromePdfModule["htmlToPdf"]>();

  public readonly module: ChromePdfModule;

  public constructor() {
    this.module = {
      htmlToPdf: (htmlPath, pdfPath) => this.htmlToPdfSpy(htmlPath, pdfPath),
    };
  }

  public pdfWrittenTo(): string | undefined {
    return this.htmlToPdfSpy.mock.calls[0]?.[1];
  }
}
