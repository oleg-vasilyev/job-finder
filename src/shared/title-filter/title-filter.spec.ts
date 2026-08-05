import { describe, expect, it } from "vitest";
import { passesTitleFilter, searchableText } from "#shared/title-filter/title-filter.ts";
import type { TitleFilter } from "#shared/title-filter/title-filter.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const filterOf = (include: string[], exclude: string[]): TitleFilter => ({
  include: include.map((pattern) => new RegExp(pattern, "i")),
  exclude: exclude.map((pattern) => new RegExp(pattern, "i")),
});

const jobWith = (fields: Partial<RawJob>): RawJob => ({
  source: "remotive",
  title: "Frontend Engineer",
  company: "Acme",
  url: "https://example.com/job/1",
  ...fields,
});

describe("passesTitleFilter()", () => {
  it("should keep a title an include pattern matches", () => {
    expect(passesTitleFilter("Senior React Developer", filterOf(["react"], []))).toBe(true);
  });

  it("should drop a title no include pattern matches", () => {
    expect(passesTitleFilter("Backend Java Developer", filterOf(["react"], []))).toBe(false);
  });

  it("should drop an excluded title even when an include matches it", () => {
    const filter = filterOf(["react"], ["junior"]);

    expect(passesTitleFilter("Junior React Developer", filter)).toBe(false);
  });

  it("should ignore case, since the patterns carry the flag", () => {
    expect(passesTitleFilter("SENIOR REACT DEVELOPER", filterOf(["react"], []))).toBe(true);
  });

  it("should drop everything when nothing is included", () => {
    expect(passesTitleFilter("Senior React Developer", filterOf([], []))).toBe(false);
  });

  it("should match on any one of several include patterns", () => {
    const filter = filterOf(["vue", "react", "angular"], []);

    expect(passesTitleFilter("Angular Team Lead", filter)).toBe(true);
  });

  it("should drop a title any one of several excludes matches", () => {
    const filter = filterOf(["react"], ["wordpress", "shopify", "intern"]);

    expect(passesTitleFilter("React and Shopify Developer", filter)).toBe(false);
  });
});

describe("searchableText()", () => {
  it("should search the tags as well as the title, since tags carry the stack", () => {
    const job = jobWith({ title: "Software Engineer", tags: ["react", "typescript"] });

    expect(passesTitleFilter(searchableText(job), filterOf(["react"], []))).toBe(true);
  });

  it("should survive a job that carries no tags", () => {
    expect(searchableText(jobWith({ title: "Software Engineer" }))).toBe("Software Engineer ");
  });

  it("should keep the title first, so a title-anchored pattern still matches", () => {
    const job = jobWith({ title: "Frontend Lead", tags: ["remote"] });

    expect(searchableText(job)).toBe("Frontend Lead remote");
  });

  it("should join several tags with a space rather than run them together", () => {
    const job = jobWith({ title: "Engineer", tags: ["vue", "nuxt"] });

    expect(searchableText(job)).toBe("Engineer vue nuxt");
  });
});
