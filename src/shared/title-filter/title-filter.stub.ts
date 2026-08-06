import { vi } from "vitest";


type TitleFilterModule = typeof import("#shared/title-filter/title-filter.ts");

export class TitleFilterStub {
  public passesTitleFilterSpy = vi.fn<TitleFilterModule["passesTitleFilter"]>();
  public searchableTextSpy = vi.fn<TitleFilterModule["searchableText"]>();

  public readonly module: TitleFilterModule;

  public constructor() {
    this.passesTitleFilterSpy.mockReturnValue(true);
    this.searchableTextSpy.mockImplementation((job) => job.title);

    this.module = {
      passesTitleFilter: (text, filter) => this.passesTitleFilterSpy(text, filter),
      searchableText: (job) => this.searchableTextSpy(job),
    };
  }

  public textsFiltered(): string[] {
    return this.passesTitleFilterSpy.mock.calls.map(([text]) => text);
  }
}
