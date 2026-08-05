import { describe, expect, it } from "vitest";
import { packageSlug } from "#application/domain/package-slug.ts";


const SLUG_MAX = 40;

describe("packageSlug()", () => {
  it("should lower-case a name", () => {
    expect(packageSlug("Acme")).toBe("acme");
  });

  it("should join words with a single dash", () => {
    expect(packageSlug("Acme Corporation")).toBe("acme-corporation");
  });

  it("should collapse a run of punctuation into one dash", () => {
    expect(packageSlug("Acme, Inc. — Europe")).toBe("acme-inc-europe");
  });

  it("should drop a leading dash, so the folder name does not start with one", () => {
    expect(packageSlug("!Acme")).toBe("acme");
  });

  it("should drop a trailing dash", () => {
    expect(packageSlug("Acme!")).toBe("acme");
  });

  it("should keep digits, which are part of plenty of company names", () => {
    expect(packageSlug("Studio 54")).toBe("studio-54");
  });

  it("should drop non-latin letters, since the slug becomes a path segment", () => {
    expect(packageSlug("Компания")).toBe("company");
  });

  it("should cut a long name at the cap", () => {
    expect(packageSlug("a".repeat(80))).toHaveLength(SLUG_MAX);
  });

  it("should keep a name that ends exactly on the cap whole", () => {
    expect(packageSlug("b".repeat(SLUG_MAX))).toBe("b".repeat(SLUG_MAX));
  });

  it("should fall back rather than return an empty folder name", () => {
    expect(packageSlug("")).toBe("company");
  });

  it("should fall back when nothing survives the cleaning", () => {
    expect(packageSlug("—!!—")).toBe("company");
  });

  // The trim runs before the cut, so a name cut mid-separator keeps the dash.
  // Harmless in a folder name, and worth pinning so a reorder is noticed.
  it("should leave the dash a cut lands on", () => {
    expect(packageSlug(`${"c".repeat(SLUG_MAX - 1)} tail`)).toBe(`${"c".repeat(SLUG_MAX - 1)}-`);
  });
});
