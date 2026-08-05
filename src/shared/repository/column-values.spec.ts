import { describe, expect, it } from "vitest";
import { nullableNum, nullableText, num, numberOr, text } from "#shared/repository/column-values.ts";


describe("numberOr()", () => {
  it("should keep a number", () => {
    expect(numberOr(42, 7)).toBe(42);
  });

  it("should keep zero rather than mistake it for missing", () => {
    expect(numberOr(0, 7)).toBe(0);
  });

  it("should narrow a bigint, which is what SQLite returns for a large integer", () => {
    expect(numberOr(9n, 7)).toBe(9);
  });

  it("should fall back when the column holds text", () => {
    expect(numberOr("42", 7)).toBe(7);
  });

  it("should fall back when the column is null", () => {
    expect(numberOr(null, 7)).toBe(7);
  });

  it("should fall back when the column was added after the row was written", () => {
    expect(numberOr(undefined, 7)).toBe(7);
  });
});

describe("num()", () => {
  it("should read a stored number", () => {
    expect(num(5)).toBe(5);
  });

  it("should call a missing number zero, so a count can be added up", () => {
    expect(num(undefined)).toBe(0);
  });

  it("should call a null number zero too", () => {
    expect(num(null)).toBe(0);
  });
});

describe("nullableNum()", () => {
  it("should keep a score the scorer wrote", () => {
    expect(nullableNum(73)).toBe(73);
  });

  it("should keep a score of zero, which a dealbreaker earns", () => {
    expect(nullableNum(0)).toBe(0);
  });

  it("should report an unscored job as null rather than as zero", () => {
    expect(nullableNum(null)).toBeNull();
  });

  it("should report a column added later as null", () => {
    expect(nullableNum(undefined)).toBeNull();
  });

  it("should still narrow a bigint when there is one", () => {
    expect(nullableNum(12n)).toBe(12);
  });
});

describe("text()", () => {
  it("should keep a stored string", () => {
    expect(text("Frontend Lead")).toBe("Frontend Lead");
  });

  it("should keep an empty string", () => {
    expect(text("")).toBe("");
  });

  it("should turn a null column into an empty string, since callers concatenate it", () => {
    expect(text(null)).toBe("");
  });

  it("should not stringify a number, which would hide a wrong column", () => {
    expect(text(7)).toBe("");
  });
});

describe("nullableText()", () => {
  it("should keep a stored string", () => {
    expect(nullableText("abc")).toBe("abc");
  });

  it("should keep an empty string as a value the row holds", () => {
    expect(nullableText("")).toBe("");
  });

  it("should report a null column as null, which the contract distinguishes", () => {
    expect(nullableText(null)).toBeNull();
  });

  it("should report a missing column as null", () => {
    expect(nullableText(undefined)).toBeNull();
  });
});
