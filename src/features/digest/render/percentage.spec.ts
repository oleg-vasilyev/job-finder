import { describe, expect, it } from "vitest";
import { percentage } from "#digest/render/percentage.ts";


describe("percentage()", () => {
  it("should dash a share of nothing rather than divide by zero", () => {
    expect(percentage(0, 0)).toBe("—");
  });

  it("should dash even a non-zero part of nothing", () => {
    expect(percentage(5, 0)).toBe("—");
  });

  it("should round a share big enough to read as a whole number", () => {
    expect(percentage(50, 100)).toBe("50%");
  });

  it("should round a whole share to the nearest per cent", () => {
    expect(percentage(333, 1000)).toBe("33%");
  });

  it("should round up at the halfway mark", () => {
    expect(percentage(155, 1000)).toBe("16%");
  });

  it("should round the whole of a whole", () => {
    expect(percentage(7, 7)).toBe("100%");
  });

  it("should keep a decimal below ten per cent, where a rounded number reads as none", () => {
    expect(percentage(9, 100)).toBe("9.0%");
  });

  it("should keep a decimal on the small share this report is usually reporting", () => {
    expect(percentage(3, 1000)).toBe("0.3%");
  });

  it("should round to a whole number exactly at ten per cent", () => {
    expect(percentage(10, 100)).toBe("10%");
  });

  it("should keep a decimal just below ten per cent", () => {
    expect(percentage(99, 1000)).toBe("9.9%");
  });

  it("should say 0.0% rather than nothing when the filter kept none of many", () => {
    expect(percentage(0, 1000)).toBe("0.0%");
  });
});
