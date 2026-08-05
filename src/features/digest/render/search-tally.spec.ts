import { describe, expect, it } from "vitest";
import { searchTally } from "#digest/render/search-tally.ts";


describe("searchTally()", () => {
  it("should say one search in the singular", () => {
    expect(searchTally(1)).toBe("1 search");
  });

  it("should say two searches in the plural", () => {
    expect(searchTally(2)).toBe("2 searches");
  });

  it("should say no searches in the plural, as English does", () => {
    expect(searchTally(0)).toBe("0 searches");
  });

  it("should keep the plural for a day's worth of passes", () => {
    expect(searchTally(96)).toBe("96 searches");
  });
});
