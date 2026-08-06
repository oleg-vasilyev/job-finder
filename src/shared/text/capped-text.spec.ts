import { describe, expect, it } from "vitest";
import { cappedTo } from "#shared/text/capped-text.ts";


const ROCKET = "\u{1f680}";

const LOWEST_PAIRED = "\u{10000}";
const HIGHEST_PAIRED = "\u{10fc00}";
const HALF_A_PAIR = "\ud83d";

describe("cappedTo()", () => {
  it("should return short text as it was given", () => {
    expect(cappedTo("hello", 10)).toBe("hello");
  });

  it("should return text of exactly the limit untouched", () => {
    expect(cappedTo("hello", 5)).toBe("hello");
  });

  it("should cut longer text to the limit", () => {
    expect(cappedTo("hello world", 5)).toBe("hello");
  });

  it("should cut one short rather than through a surrogate pair", () => {
    expect(cappedTo(`ab${ROCKET}`, 3)).toBe("ab");
  });

  it("should keep a character that ends exactly at the limit whole", () => {
    expect(cappedTo(`ab${ROCKET}cd`, 4)).toBe(`ab${ROCKET}`);
  });

  it("should cut before the lowest character that needs a pair", () => {
    expect(cappedTo(`ab${LOWEST_PAIRED}`, 3)).toBe("ab");
  });

  it("should cut before the highest character that needs a pair", () => {
    expect(cappedTo(`ab${HIGHEST_PAIRED}`, 3)).toBe("ab");
  });

  it("should leave text that is exactly the limit alone, half a pair and all", () => {
    expect(cappedTo(`ab${HALF_A_PAIR}`, 3)).toBe(`ab${HALF_A_PAIR}`);
  });

  it("should return nothing for a limit of zero", () => {
    expect(cappedTo("hello", 0)).toBe("");
  });

  it("should leave empty text empty", () => {
    expect(cappedTo("", 5)).toBe("");
  });
});
