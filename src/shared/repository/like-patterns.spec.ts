import { describe, expect, it } from "vitest";
import {
  linkedInJobUrlPatterns,
  literally,
  startingWith,
} from "#shared/repository/like-patterns.ts";


describe("literally()", () => {
  it("should escape a percent, which LIKE otherwise reads as any text", () => {
    expect(literally("a%b")).toBe("a\\%b");
  });

  it("should escape an underscore, which LIKE otherwise reads as any character", () => {
    expect(literally("job_1")).toBe("job\\_1");
  });

  it("should escape a backslash, or the escape character would escape the wrong thing", () => {
    expect(literally("a\\b")).toBe("a\\\\b");
  });

  it("should leave a url with none of them alone", () => {
    expect(literally("https://example.com/jobs/7")).toBe("https://example.com/jobs/7");
  });
});

describe("startingWith()", () => {
  it("should end in the wildcard, since that is what makes it a prefix match", () => {
    expect(startingWith("https://example.com/j")).toBe("https://example.com/j%");
  });

  it("should escape the prefix, so a url with an underscore matches only itself", () => {
    expect(startingWith("https://example.com/job_1")).toBe("https://example.com/job\\_1%");
  });
});

describe("linkedInJobUrlPatterns()", () => {
  it("should match a url the id ends", () => {
    expect(linkedInJobUrlPatterns("4123").atEnd).toBe("%/jobs/view/4123");
  });

  it("should match a url the id is followed by a path in", () => {
    expect(linkedInJobUrlPatterns("4123").beforePath).toBe("%/jobs/view/4123/%");
  });

  it("should match a url the id is followed by a query in", () => {
    expect(linkedInJobUrlPatterns("4123").beforeQuery).toBe("%/jobs/view/4123?%");
  });

  it("should escape an id that carries a wildcard, unlikely as that is", () => {
    expect(linkedInJobUrlPatterns("4_3").atEnd).toBe("%/jobs/view/4\\_3");
  });
});
