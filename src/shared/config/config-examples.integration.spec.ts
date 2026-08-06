import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { deriveConfig } from "#shared/config/derive-config.ts";
import { rootDir } from "#shared/config/env.ts";
import { passesTitleFilter } from "#shared/title-filter/title-filter.ts";
import type { Config } from "#shared/config/derive-config.ts";


const shipped = (relativePath: string): unknown =>
  parse(readFileSync(resolve(rootDir, relativePath), "utf8"));

const configFromTheExamples = (): Config =>
  deriveConfig(shipped("config/settings.example.yaml"), shipped("profile/profile.example.yaml"));

describe("the settings and profile a new user is handed", () => {
  it("should parse into a config rather than throw", () => {
    expect(() => configFromTheExamples()).not.toThrow();
  });

  it("should carry the watchlist out of the settings file, which nothing can derive", () => {
    expect(configFromTheExamples().atsWatchlist).toEqual({
      greenhouse: ["figma", "vercel"],
      lever: [],
      ashby: ["linear"],
    });
  });

  it("should search the city the profile names, not the worldwide fallback", () => {
    const searches = configFromTheExamples().linkedinGuest.searches;

    expect(searches.map((search) => search.location)).toContain("Berlin, Germany");
  });

  it("should search for the stack the profile puts first", () => {
    const searches = configFromTheExamples().linkedinGuest.searches;

    expect(searches.map((search) => search.keywords)).toContain("React");
  });

  it("should notice the profile targets management and search for that too", () => {
    expect(configFromTheExamples().remotive.searches).toContain("frontend engineering manager");
  });

  it("should keep the backslashes YAML hands a plain scalar, so the regex still means what it says", () => {
    const filter = configFromTheExamples().titleFilter;

    expect(passesTitleFilter("UI Engineer", filter)).toBe(true);
    expect(passesTitleFilter("Building the UI of a guitar", filter)).toBe(false);
  });

  it("should let the roles the profile targets through the pre-filter", () => {
    const filter = configFromTheExamples().titleFilter;

    expect(passesTitleFilter("Senior React Engineer", filter)).toBe(true);
    expect(passesTitleFilter("Frontend Tech Lead", filter)).toBe(true);
  });

  it("should still keep the default noise out", () => {
    const filter = configFromTheExamples().titleFilter;

    expect(passesTitleFilter("Junior React Developer", filter)).toBe(false);
    expect(passesTitleFilter("WordPress Developer", filter)).toBe(false);
  });
});
