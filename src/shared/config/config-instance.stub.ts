import type { Config } from "#shared/config/derive-config.ts";


type ConfigInstanceModule = typeof import("#shared/config/config-instance.ts");

// The derived configuration as a plain object a spec can rewrite before the
// subject reads it. `module` holds the same reference, so assigning
// `stub.config.thresholds.review = 90` is what the subject sees.
export class ConfigInstanceStub {
  public readonly config: Config = {
    dbPath: "data/jobs.db",
    llm: { scoringModel: "sonnet", packageModel: "sonnet", scoreBatchSize: 8 },
    packages: { outDir: "out/packages", chromePath: "" },
    thresholds: { prepare: 75, review: 60 },
    titleFilter: { include: [], exclude: [] },
    atsWatchlist: { greenhouse: [], lever: [], ashby: [] },
    remotive: { searches: [] },
    linkedinGuest: { pagesPerSearch: 2, searches: [] },
  };

  public readonly module: ConfigInstanceModule;

  public constructor() {
    this.module = { config: this.config };
  }
}
