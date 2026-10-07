import { vi } from "vitest";
import type { Config } from "#shared/config/derive-config.ts";


type DeriveConfigModule = typeof import("#shared/config/derive-config.ts");


const EMPTY_CONFIG: Config = {
  dbPath: "",
  llm: {
    scoringModel: "",
    scoringEffort: null,
    packageModel: "",
    packageEffort: null,
    scoreBatchSize: 0,
  },
  packages: { outDir: "", chromePath: "" },
  thresholds: { prepare: 0, review: 0 },
  schedule: { boardMinutes: 0, mailMinutes: 0, pipelineHours: 0 },
  titleFilter: { include: [], exclude: [] },
  atsWatchlist: { greenhouse: [], lever: [], ashby: [] },
  remotive: { searches: [] },
  linkedinGuest: { pagesPerSearch: 0, searches: [] },
};

export class DeriveConfigStub {
  public deriveConfigSpy = vi.fn<DeriveConfigModule["deriveConfig"]>();

  public readonly module: DeriveConfigModule;

  public constructor() {
    this.deriveConfigSpy.mockReturnValue(EMPTY_CONFIG);

    this.module = {
      deriveConfig: (settings, profile) => this.deriveConfigSpy(settings, profile),
    };
  }

  public settingsGiven(): unknown {
    return this.deriveConfigSpy.mock.calls[0]?.[0];
  }

  public profileGiven(): unknown {
    return this.deriveConfigSpy.mock.calls[0]?.[1];
  }
}
