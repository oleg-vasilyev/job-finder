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

  it("should decode an escaped entity once, so a posting that writes &lt; keeps saying it", () => {
    expect(decodeEntities("&amp;lt;")).toBe("&lt;");
  });

  it("should decode a hex entity, which is how a right quote arrives", () => {
    expect(decodeEntities("we&#x2019;re hiring")).toBe("we’re hiring");
  });

  it("should decode an uppercase hex entity, since the case is the author's choice", () => {
    expect(decodeEntities("&#X2019;")).toBe("’");
  });

  it("should decode an apostrophe by name", () => {
    expect(decodeEntities("O&apos;Brien")).toBe("O'Brien");
  });

  it("should decode a non-breaking space into a space the collapser can eat", () => {
    expect(decodeEntities("Remote&nbsp;first")).toBe("Remote first");
  });

  it("should decode a codepoint above the basic plane rather than mangling it", () => {
    expect(decodeEntities("&#128640;")).toBe("\u{1f680}");
  });

  it("should decode the highest codepoint there is", () => {
    expect(decodeEntities("&#1114111;")).toBe("\u{10ffff}");
  });

  it("should leave a codepoint no character can hold as it was written", () => {
    expect(decodeEntities("&#1114112;")).toBe("&#1114112;");
  });

  it("should leave an entity it does not know alone", () => {
    expect(decodeEntities("caf&eacute;")).toBe("caf&eacute;");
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

  it("should keep a greater-than inside an attribute out of the text", () => {
    expect(stripTags('<a title="pay > market">link</a>')).toBe(" link ");
  });

  it("should keep a greater-than inside a single-quoted attribute out of the text too", () => {
    expect(stripTags("<a title='pay > market'>link</a>")).toBe(" link ");
  });

  it("should remove what a script says, not only its tags", () => {
    expect(stripTags("<script>var pay = 1;</script>Build")).toBe(" Build");
  });

  it("should remove a script whose closing tag is padded", () => {
    expect(stripTags("<script>var pay = 1;</script >Build")).toBe(" Build");
  });

  it("should remove what a stylesheet says, which is never posting text", () => {
    expect(stripTags("<style>.a { color: red }</style>Build")).toBe(" Build");
  });

  it("should remove a comment whole, including a bracket inside it", () => {
    expect(stripTags("<!-- a > b -->Build")).toBe(" Build");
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
