import { describe, expect, it } from "vitest";
import { isNodeSupported } from "#setup/domain/node-version.ts";


describe("isNodeSupported()", () => {
  it("should accept the version this project is built for", () => {
    expect(isNodeSupported("24.13.0")).toBe(true);
  });

  it("should accept a newer major", () => {
    expect(isNodeSupported("25.0.0")).toBe(true);
  });

  it("should accept the first release of the minimum major", () => {
    expect(isNodeSupported("24.0.0")).toBe(true);
  });

  it("should refuse the major below the minimum", () => {
    expect(isNodeSupported("22.11.0")).toBe(false);
  });

  it("should refuse a much older major", () => {
    expect(isNodeSupported("18.0.0")).toBe(false);
  });

  it("should read the major, not the whole version as a number", () => {
    expect(isNodeSupported("9.99.99")).toBe(false);
  });

  it("should refuse a version it cannot read at all", () => {
    expect(isNodeSupported("")).toBe(false);
  });
});
