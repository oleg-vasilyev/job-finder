import { describe, expect, it } from "vitest";
import { escapeHtml } from "#shared/text/html-escape.ts";


describe("escapeHtml()", () => {
  it("should leave ordinary text alone", () => {
    expect(escapeHtml("Senior Frontend Engineer")).toBe("Senior Frontend Engineer");
  });

  it("should escape an ampersand in a company name", () => {
    expect(escapeHtml("Black & McDonald")).toBe("Black &amp; McDonald");
  });

  it("should escape a less-than sign", () => {
    expect(escapeHtml("a < b")).toBe("a &lt; b");
  });

  it("should escape a greater-than sign", () => {
    expect(escapeHtml("b > a")).toBe("b &gt; a");
  });

  it("should escape a whole tag, so it cannot open an element", () => {
    expect(escapeHtml("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;"
    );
  });

  it("should escape every occurrence, not only the first", () => {
    expect(escapeHtml("a & b & c")).toBe("a &amp; b &amp; c");
  });

  it("should escape the ampersand first, so an escaped bracket is not escaped twice", () => {
    expect(escapeHtml("<")).toBe("&lt;");
  });

  it("should turn an already-escaped entity into its literal text", () => {
    expect(escapeHtml("&amp;")).toBe("&amp;amp;");
  });

  it("should leave an empty string empty", () => {
    expect(escapeHtml("")).toBe("");
  });

  it("should leave a quote alone, since these strings never land in an attribute", () => {
    expect(escapeHtml(`say "hi"`)).toBe(`say "hi"`);
  });
});
