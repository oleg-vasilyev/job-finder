import { describe, expect, it } from "vitest";
import {
  collapseWhitespace,
  decodeEntities,
  plainText,
  stripTags,
} from "#shared/text/html-text.ts";


describe("decodeEntities()", () => {
  it("should decode an ampersand, which company names are full of", () => {
    expect(decodeEntities("Black &amp; McDonald")).toBe("Black & McDonald");
  });

  it("should decode angle brackets", () => {
    expect(decodeEntities("&lt;script&gt;")).toBe("<script>");
  });

  it("should decode a quote", () => {
    expect(decodeEntities("the &quot;lead&quot; role")).toBe('the "lead" role');
  });

  it("should decode a numeric entity, which is how apostrophes arrive", () => {
    expect(decodeEntities("O&#39;Brien")).toBe("O'Brien");
  });

  it("should decode several numeric entities in one string", () => {
    expect(decodeEntities("&#72;&#105;")).toBe("Hi");
  });

  // The rules run one after another over the whole string, so decoding &amp;
  // first can expose an entity that the next rule then decodes as well. This
  // has always been the behaviour; it is asserted so a rewrite cannot change it
  // by accident.
  it("should decode an escaped entity twice, because the rules run in sequence", () => {
    expect(decodeEntities("&amp;lt;")).toBe("<");
  });

  it("should leave text with no entities alone", () => {
    expect(decodeEntities("Frontend Engineer")).toBe("Frontend Engineer");
  });

  it("should leave whitespace as it found it, since collapsing is a separate step", () => {
    expect(decodeEntities("a  \n b")).toBe("a  \n b");
  });
});

describe("stripTags()", () => {
  it("should replace a tag with a space, so two words do not run together", () => {
    expect(stripTags("<p>Build</p><p>things</p>")).toBe(" Build  things ");
  });

  it("should remove a tag carrying attributes", () => {
    expect(stripTags('<a href="https://example.com">link</a>')).toBe(" link ");
  });

  it("should leave text with no markup alone", () => {
    expect(stripTags("Frontend Engineer")).toBe("Frontend Engineer");
  });

  it("should not touch an entity, which is not markup yet", () => {
    expect(stripTags("&lt;b&gt;")).toBe("&lt;b&gt;");
  });
});

describe("collapseWhitespace()", () => {
  it("should collapse a run of spaces", () => {
    expect(collapseWhitespace("a    b")).toBe("a b");
  });

  it("should collapse a newline into a space", () => {
    expect(collapseWhitespace("a\nb")).toBe("a b");
  });

  it("should collapse a mixed run of tabs and newlines", () => {
    expect(collapseWhitespace("a \t\n\r b")).toBe("a b");
  });

  it("should trim the ends, which a stripped tag always leaves", () => {
    expect(collapseWhitespace("  a b  ")).toBe("a b");
  });

  it("should reduce whitespace-only text to nothing", () => {
    expect(collapseWhitespace("  \n ")).toBe("");
  });
});

describe("plainText()", () => {
  it("should read a posting the way a scorer needs it", () => {
    expect(plainText("<p>Build   <b>things</b></p>")).toBe("Build things");
  });

  it("should keep an encoded angle bracket as text rather than eat it as markup", () => {
    expect(plainText("<p>Use &lt;canvas&gt; here</p>")).toBe("Use <canvas> here");
  });

  it("should decode an ampersand inside markup", () => {
    expect(plainText("<span>Black &amp; McDonald</span>")).toBe("Black & McDonald");
  });

  it("should return nothing for markup with no text in it", () => {
    expect(plainText("<div><br></div>")).toBe("");
  });
});
