import { describe, expect, it } from "vitest";
import { deriveConfig } from "#shared/config/derive-config.ts";


const sourcesOf = (patterns: RegExp[]): string[] => patterns.map((pattern) => pattern.source);

const noFiles = () => deriveConfig({}, {});

const withProfile = (profile: unknown) => deriveConfig({}, profile);

const withSettings = (settings: unknown) => deriveConfig(settings, {});

const angularProfile = {
  identity: { location: "Tbilisi, Georgia" },
  targets: { primary_stack: ["Angular", "TypeScript"], roles_primary: ["Frontend Developer"] },
};

describe("deriveConfig() with nothing configured", () => {
  it("should still produce a usable database path", () => {
    expect(noFiles().dbPath).toBe("data/jobs.db");
  });

  it("should default both models to sonnet", () => {
    expect(noFiles().llm).toEqual({
      scoringModel: "sonnet",
      scoringEffort: null,
      packageModel: "sonnet",
      packageEffort: null,
      scoreBatchSize: 8,
    });
  });

  it("should default the routing thresholds", () => {
    expect(noFiles().thresholds).toEqual({ prepare: 75, review: 60 });
  });

  it("should default the check intervals to the pace a dry market deserves", () => {
    expect(noFiles().schedule).toEqual({
      boardMinutes: 10,
      mailMinutes: 120,
      pipelineHours: 12,
    });
  });

  it("should leave the Chrome path empty so the OS default is used", () => {
    expect(noFiles().packages.chromePath).toBe("");
  });

  it("should write built packages where the tools and the README expect them", () => {
    expect(noFiles().packages.outDir).toBe("out/packages");
  });

  it("should watch no ATS boards until the user names companies", () => {
    expect(noFiles().atsWatchlist).toEqual({ greenhouse: [], lever: [], ashby: [] });
  });

  it("should fall back to generic role wording when the profile names no stack", () => {
    expect(sourcesOf(noFiles().titleFilter.include)).toEqual([
      "front[\\s-]?end",
      "web (developer|engineer)",
      "(team|tech) lead",
    ]);
  });

  it("should still exclude the title noise that fits no stack", () => {
    expect(sourcesOf(noFiles().titleFilter.exclude)).toEqual([
      "\\bwordpress\\b",
      "\\bshopify\\b",
      "\\bdrupal\\b",
      "intern(ship)?\\b",
      "\\bjunior\\b",
    ]);
  });

  it("should search worldwide when the profile gives no location", () => {
    expect(noFiles().linkedinGuest.searches).toEqual([
      { keywords: "Frontend", location: "Worldwide", remoteOnly: false },
      { keywords: "Frontend", location: "Worldwide", remoteOnly: false },
      { keywords: "Frontend", location: "Worldwide", remoteOnly: true },
    ]);
  });

  it("should compile every filter pattern case-insensitively", () => {
    const { include, exclude } = noFiles().titleFilter;

    for (const pattern of [...include, ...exclude]) {
      expect(pattern.flags).toBe("i");
    }
  });
});

describe("deriveConfig() against a hand-written file", () => {
  it("should survive a settings file that is not a map at all", () => {
    expect(withSettings("nonsense").thresholds).toEqual({ prepare: 75, review: 60 });
  });

  it("should survive a profile file that is not a map at all", () => {
    expect(withProfile(["a", "b"]).llm.scoringModel).toBe("sonnet");
  });

  it("should survive a null profile, which is what an empty file parses to", () => {
    expect(withProfile(null).thresholds.review).toBe(60);
  });

  it("should ignore a threshold that is not a number", () => {
    expect(withSettings({ thresholds: { prepare: "high" } }).thresholds.prepare).toBe(75);
  });

  it("should ignore a batch size that is not finite", () => {
    expect(withSettings({ llm: { scoreBatchSize: Number.NaN } }).llm.scoreBatchSize).toBe(8);
  });

  it("should ignore a model name that is empty", () => {
    expect(withSettings({ llm: { scoringModel: "" } }).llm.scoringModel).toBe("sonnet");
  });
});

describe("deriveConfig() deriving the search from the profile", () => {
  it("should build the title filter from the stack the profile names", () => {
    expect(sourcesOf(withProfile(angularProfile).titleFilter.include)).toEqual([
      "angular",
      "typescript",
      "front[\\s-]?end",
      "web (developer|engineer)",
      "(team|tech) lead",
    ]);
  });

  it("should escape a stack entry, or 'Node.js' would match 'NodeXjs'", () => {
    const config = withProfile({ targets: { primary_stack: ["Node.js", "C++"] } });

    expect(sourcesOf(config.titleFilter.include).slice(0, 2)).toEqual([
      "node\\.js",
      "c\\+\\+",
    ]);
  });

  it("should search the home city with the main stack, then remote worldwide", () => {
    expect(withProfile(angularProfile).linkedinGuest.searches).toEqual([
      { keywords: "Angular", location: "Tbilisi, Georgia", remoteOnly: false },
      { keywords: "Frontend", location: "Tbilisi, Georgia", remoteOnly: false },
      { keywords: "Angular", location: "Worldwide", remoteOnly: true },
    ]);
  });

  it("should derive the Remotive searches from the same stack, lower cased", () => {
    expect(withProfile(angularProfile).remotive.searches).toEqual(["angular", "frontend lead"]);
  });

  it("should add a manager search when a primary role mentions one", () => {
    const config = withProfile({
      identity: { location: "Berlin" },
      targets: { primary_stack: ["React"], roles_primary: ["Engineering Manager"] },
    });

    expect(config.linkedinGuest.searches).toContainEqual({
      keywords: "Engineering Manager",
      location: "Berlin",
      remoteOnly: false,
    });
  });

  it("should notice a manager role listed as secondary too", () => {
    const config = withProfile({
      targets: { primary_stack: ["React"], roles_secondary: ["Frontend Manager"] },
    });

    expect(sourcesOf(config.titleFilter.include)).toContain("engineering manager");
  });

  it("should extend the Remotive searches for a manager as well", () => {
    const config = withProfile({
      targets: { primary_stack: ["React"], roles_primary: ["Team Manager"] },
    });

    expect(config.remotive.searches).toEqual([
      "react",
      "frontend lead",
      "frontend engineering manager",
    ]);
  });

  it("should not add manager searches for a role that only mentions leading", () => {
    const config = withProfile({
      targets: { primary_stack: ["React"], roles_primary: ["Tech Lead"] },
    });

    expect(config.remotive.searches).toEqual(["react", "frontend lead"]);
  });
});

describe("deriveConfig() where settings override the profile", () => {
  it("should name the file when a pattern is not a valid regular expression", () => {
    expect(() => deriveConfig({ titleFilter: { include: ["lead("] } }, angularProfile)).toThrow(
      "settings.yaml"
    );
  });

  it("should quote the pattern it could not compile, since the file may hold many", () => {
    expect(() => deriveConfig({ titleFilter: { exclude: ["a[b"] } }, angularProfile)).toThrow(
      "a[b"
    );
  });

  it("should replace the derived include list outright", () => {
    const config = deriveConfig({ titleFilter: { include: ["vue"] } }, angularProfile);

    expect(sourcesOf(config.titleFilter.include)).toEqual(["vue"]);
  });

  it("should append extraInclude to the derived list rather than replace it", () => {
    const config = deriveConfig({ titleFilter: { extraInclude: ["\\bui\\b"] } }, angularProfile);

    expect(sourcesOf(config.titleFilter.include)).toEqual([
      "angular",
      "typescript",
      "front[\\s-]?end",
      "web (developer|engineer)",
      "(team|tech) lead",
      "\\bui\\b",
    ]);
  });

  it("should append extraInclude to an explicit include list too", () => {
    const config = deriveConfig(
      { titleFilter: { include: ["vue"], extraInclude: ["svelte"] } },
      angularProfile
    );

    expect(sourcesOf(config.titleFilter.include)).toEqual(["vue", "svelte"]);
  });

  it("should treat a key written with no value as absent, not as an empty list", () => {
    const config = deriveConfig({ titleFilter: { include: null } }, angularProfile);

    expect(sourcesOf(config.titleFilter.include)).toContain("angular");
  });

  it("should replace the exclude list outright when one is given", () => {
    const config = withSettings({ titleFilter: { exclude: ["\\bqa\\b"] } });

    expect(sourcesOf(config.titleFilter.exclude)).toEqual(["\\bqa\\b"]);
  });

  it("should append extraExclude to the default noise list", () => {
    const config = withSettings({ titleFilter: { extraExclude: ["\\bqa\\b"] } });

    expect(sourcesOf(config.titleFilter.exclude).at(-1)).toBe("\\bqa\\b");
  });

  it("should take the thresholds the user set", () => {
    expect(withSettings({ thresholds: { prepare: 80, review: 55 } }).thresholds).toEqual({
      prepare: 80,
      review: 55,
    });
  });

  it("should take one threshold and default the other", () => {
    expect(withSettings({ thresholds: { review: 50 } }).thresholds).toEqual({
      prepare: 75,
      review: 50,
    });
  });

  it("should take the check intervals the user set", () => {
    const config = withSettings({
      schedule: { boardMinutes: 4, mailMinutes: 45, pipelineHours: 6 },
    });

    expect(config.schedule).toEqual({ boardMinutes: 4, mailMinutes: 45, pipelineHours: 6 });
  });

  it("should take one interval and default the other two", () => {
    expect(withSettings({ schedule: { pipelineHours: 6 } }).schedule).toEqual({
      boardMinutes: 10,
      mailMinutes: 120,
      pipelineHours: 6,
    });
  });

  it("should refuse an interval of zero rather than run the check on every tick", () => {
    expect(() => withSettings({ schedule: { pipelineHours: 0 } })).toThrow(
      /schedule\.pipelineHours .* positive number, got 0/
    );
  });

  it("should refuse a negative interval, naming the key that is wrong", () => {
    expect(() => withSettings({ schedule: { mailMinutes: -5 } })).toThrow(
      /schedule\.mailMinutes .* positive number, got -5/
    );
  });

  it("should refuse a zero board interval too, the guard not being about one key", () => {
    expect(() => withSettings({ schedule: { boardMinutes: 0 } })).toThrow(/schedule\.boardMinutes/);
  });

  it("should fall back to the default when an interval is not a number at all", () => {
    expect(withSettings({ schedule: { pipelineHours: "twelve" } }).schedule.pipelineHours).toBe(12);
  });

  it("should take the models and batch size the user set", () => {
    const config = withSettings({
      llm: {
        scoringModel: "haiku",
        scoringEffort: "low",
        packageModel: "opus",
        packageEffort: "max",
        scoreBatchSize: 4,
      },
    });

    expect(config.llm).toEqual({
      scoringModel: "haiku",
      scoringEffort: "low",
      packageModel: "opus",
      packageEffort: "max",
      scoreBatchSize: 4,
    });
  });

  it("should take every effort level the CLI knows", () => {
    const levels = ["low", "medium", "high", "xhigh", "max"].map(
      (level) => withSettings({ llm: { packageEffort: level } }).llm.packageEffort
    );

    expect(levels).toEqual(["low", "medium", "high", "xhigh", "max"]);
  });

  it("should leave the effort unset when the key is null, so no flag is passed", () => {
    expect(withSettings({ llm: { scoringEffort: null } }).llm.scoringEffort).toBeNull();
  });

  it("should refuse a scoring effort the CLI does not know, naming the key and the levels", () => {
    expect(() => withSettings({ llm: { scoringEffort: "extreme" } })).toThrow(
      "llm.scoringEffort in settings.yaml must be one of low, medium, high, xhigh, max, got extreme"
    );
  });

  it("should refuse a package effort the CLI does not know, naming that key", () => {
    expect(() => withSettings({ llm: { packageEffort: "High" } })).toThrow(/llm\.packageEffort/);
  });

  it("should refuse an effort that is not a string at all", () => {
    expect(() => withSettings({ llm: { scoringEffort: 3 } })).toThrow(/got 3/);
  });

  it("should take the Chrome path the user set", () => {
    expect(withSettings({ chromePath: "C:/chrome.exe" }).packages.chromePath).toBe("C:/chrome.exe");
  });

  it("should take the ATS watchlist, board by board", () => {
    const config = withSettings({
      sources: {
        atsWatchlist: { greenhouse: ["figma"], lever: ["ramp"], ashby: ["linear"] },
      },
    });

    expect(config.atsWatchlist).toEqual({
      greenhouse: ["figma"],
      lever: ["ramp"],
      ashby: ["linear"],
    });
  });

  it("should leave a board the user did not list empty", () => {
    const config = withSettings({ sources: { atsWatchlist: { greenhouse: ["figma"] } } });

    expect(config.atsWatchlist.lever).toEqual([]);
  });

  it("should replace the derived Remotive searches when the user lists their own", () => {
    const config = deriveConfig({ sources: { remotive: { searches: ["go"] } } }, angularProfile);

    expect(config.remotive.searches).toEqual(["go"]);
  });

  it("should take the number of LinkedIn pages to walk", () => {
    expect(withSettings({ sources: { linkedin: { pagesPerSearch: 5 } } }).linkedinGuest
      .pagesPerSearch).toBe(5);
  });

  it("should default to two LinkedIn pages, since each one costs a request", () => {
    expect(noFiles().linkedinGuest.pagesPerSearch).toBe(2);
  });

  it("should take explicit LinkedIn searches over the derived ones", () => {
    const config = deriveConfig(
      { sources: { linkedin: { searches: [{ keywords: "Go", location: "Lisbon" }] } } },
      angularProfile
    );

    expect(config.linkedinGuest.searches).toEqual([
      { keywords: "Go", location: "Lisbon", remoteOnly: false },
    ]);
  });

  it("should search nothing rather than crash when the searches block is not a list", () => {
    const config = withSettings({ sources: { linkedin: { searches: "react" } } });

    expect(config.linkedinGuest.searches).toEqual([]);
  });

  it("should keep a search that names no keywords, so the mistake is visible", () => {
    const config = withSettings({ sources: { linkedin: { searches: [{ location: "Riga" }] } } });

    expect(config.linkedinGuest.searches).toEqual([
      { keywords: "", location: "Riga", remoteOnly: false },
    ]);
  });

  it("should keep a search the user marked remote-only", () => {
    const config = withSettings({
      sources: { linkedin: { searches: [{ keywords: "Go", remoteOnly: true }] } },
    });

    expect(config.linkedinGuest.searches[0]?.remoteOnly).toBe(true);
  });

  it("should read remoteOnly as a flag, so anything but true means false", () => {
    const config = withSettings({
      sources: { linkedin: { searches: [{ keywords: "Go", remoteOnly: "yes" }] } },
    });

    expect(config.linkedinGuest.searches[0]).toEqual({
      keywords: "Go",
      location: "Worldwide",
      remoteOnly: false,
    });
  });
});
