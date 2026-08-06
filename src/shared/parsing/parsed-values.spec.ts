import { describe, expect, it } from "vitest";
import {
  asIsoDate,
  asNumber,
  asNumeric,
  asRecord,
  asString,
  asStrings,
  asWritten,
  asText,
  isUnset,
} from "#shared/parsing/parsed-values.ts";


describe("isUnset()", () => {
  it("should call a missing key unset", () => {
    expect(isUnset(undefined)).toBe(true);
  });

  it("should call a key written with nothing after it unset, since YAML makes that null", () => {
    expect(isUnset(null)).toBe(true);
  });

  it("should not call an empty string unset — the user wrote it", () => {
    expect(isUnset("")).toBe(false);
  });

  it("should not call an empty list unset", () => {
    expect(isUnset([])).toBe(false);
  });

  it("should not call zero unset", () => {
    expect(isUnset(0)).toBe(false);
  });

  it("should not call false unset", () => {
    expect(isUnset(false)).toBe(false);
  });
});

describe("asRecord()", () => {
  it("should hand back a map as it stands", () => {
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });

  it("should treat a missing block as an empty map", () => {
    expect(asRecord(undefined)).toEqual({});
  });

  it("should treat null as an empty map, since typeof calls it an object", () => {
    expect(asRecord(null)).toEqual({});
  });

  it("should treat a list as an empty map rather than index into it", () => {
    expect(asRecord([1, 2])).toEqual({});
  });

  it("should treat a bare string as an empty map", () => {
    expect(asRecord("text")).toEqual({});
  });

  it("should treat a number as an empty map", () => {
    expect(asRecord(42)).toEqual({});
  });
});

describe("asStrings()", () => {
  it("should hand back a list of strings", () => {
    expect(asStrings(["a", "b"])).toEqual(["a", "b"]);
  });

  it("should treat a missing list as an empty one", () => {
    expect(asStrings(undefined)).toEqual([]);
  });

  it("should treat a single value written without a dash as no list at all", () => {
    expect(asStrings("a")).toEqual([]);
  });

  it("should read a number in the list as its text", () => {
    expect(asStrings([7])).toEqual(["7"]);
  });

  it("should keep an empty list empty", () => {
    expect(asStrings([])).toEqual([]);
  });
});

describe("asText()", () => {
  it("should hand back a string", () => {
    expect(asText("Alex")).toBe("Alex");
  });

  it("should leave a missing field unset, so the caller can decide", () => {
    expect(asText(undefined)).toBeUndefined();
  });

  it("should leave a number unset rather than stringify it", () => {
    expect(asText(42)).toBeUndefined();
  });

  it("should hand back an empty string, which is a value the user typed", () => {
    expect(asText("")).toBe("");
  });
});

describe("asWritten()", () => {
  it("should hand back a string", () => {
    expect(asWritten("Alex")).toBe("Alex");
  });

  it("should stringify a number, which is how a board sends an id", () => {
    expect(asWritten(4267890)).toBe("4267890");
  });

  it("should stringify false rather than read it as absent", () => {
    expect(asWritten(false)).toBe("false");
  });

  it("should give an empty string for a missing field", () => {
    expect(asWritten(undefined)).toBe("");
  });

  it("should give an empty string for a key written with nothing after it", () => {
    expect(asWritten(null)).toBe("");
  });

  it("should hand back an empty string unchanged", () => {
    expect(asWritten("")).toBe("");
  });
});

describe("asString()", () => {
  it("should hand back the value when it is a string", () => {
    expect(asString("Tbilisi", "Worldwide")).toBe("Tbilisi");
  });

  it("should fall back for a missing field", () => {
    expect(asString(undefined, "Worldwide")).toBe("Worldwide");
  });

  it("should fall back for an empty string, which states nothing", () => {
    expect(asString("", "Worldwide")).toBe("Worldwide");
  });

  it("should fall back for a value of the wrong kind", () => {
    expect(asString(42, "Worldwide")).toBe("Worldwide");
  });
});

describe("asIsoDate()", () => {
  it("should read the epoch milliseconds a board posts a date as", () => {
    expect(asIsoDate(1785000000000)).toBe("2026-07-25T17:20:00.000Z");
  });

  it("should read a date written as text", () => {
    expect(asIsoDate("2026-07-25T09:20:00.000Z")).toBe("2026-07-25T09:20:00.000Z");
  });

  it("should report nothing for a missing field", () => {
    expect(asIsoDate(undefined)).toBeUndefined();
  });

  it("should report nothing for text that is not a date", () => {
    expect(asIsoDate("whenever")).toBeUndefined();
  });

  it("should report nothing for a value that is neither a number nor text", () => {
    expect(asIsoDate({ at: "noon" })).toBeUndefined();
  });

  it("should report nothing for null rather than the start of 1970", () => {
    expect(asIsoDate(null)).toBeUndefined();
  });

  it("should report nothing for a boolean, which a date would read as a number", () => {
    expect(asIsoDate(true)).toBeUndefined();
  });

  it("should report nothing for a number no date can hold", () => {
    expect(asIsoDate(Number.MAX_SAFE_INTEGER)).toBeUndefined();
  });
});

describe("asNumeric()", () => {
  it("should hand back the value when it is a number", () => {
    expect(asNumeric(8)).toBe(8);
  });

  it("should hand back zero rather than mistake it for missing", () => {
    expect(asNumeric(0)).toBe(0);
  });

  it("should report nothing for a missing field", () => {
    expect(asNumeric(undefined)).toBeUndefined();
  });

  it("should report nothing for a number written as a string", () => {
    expect(asNumeric("8")).toBeUndefined();
  });

  it("should report nothing for a value that is not finite", () => {
    expect(asNumeric(Number.POSITIVE_INFINITY)).toBeUndefined();
  });

  it("should report nothing for NaN", () => {
    expect(asNumeric(Number.NaN)).toBeUndefined();
  });
});

describe("asNumber()", () => {
  it("should hand back the value when it is a number", () => {
    expect(asNumber(8, 4)).toBe(8);
  });

  it("should hand back zero rather than mistake it for missing", () => {
    expect(asNumber(0, 4)).toBe(0);
  });

  it("should fall back for a missing field", () => {
    expect(asNumber(undefined, 4)).toBe(4);
  });

  it("should fall back for a number written as a string", () => {
    expect(asNumber("8", 4)).toBe(4);
  });

  it("should fall back for a value that is not finite", () => {
    expect(asNumber(Number.POSITIVE_INFINITY, 4)).toBe(4);
  });

  it("should fall back for NaN", () => {
    expect(asNumber(Number.NaN, 4)).toBe(4);
  });
});
