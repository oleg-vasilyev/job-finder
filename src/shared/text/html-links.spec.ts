import { beforeEach, describe, expect, it, vi } from "vitest";
import { HtmlEscapeStub } from "#shared/text/html-escape.stub.ts";


const escaping = new HtmlEscapeStub();

vi.mock("#shared/text/html-escape.ts", () => escaping.module);

const { htmlLink, linkedHtml } = await import("#shared/text/html-links.ts");

describe("htmlLink()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    escaping.escapeHtmlSpy.mockImplementation((text) => text);
  });

  it("should point the link at the address and show the text", () => {
    expect(htmlLink("https://a.io", "public")).toBe('<a href="https://a.io">public</a>');
  });

  it("should escape both the address and the text", () => {
    escaping.mark();

    expect(htmlLink("https://a.io", "public")).toBe('<a href="«https://a.io»">«public»</a>');
  });
});

describe("linkedHtml()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    escaping.escapeHtmlSpy.mockImplementation((text) => text);
  });

  it("should turn an address into a link shown without its scheme", () => {
    expect(linkedHtml("Case study: https://a.io/case/")).toBe(
      'Case study: <a href="https://a.io/case/">a.io/case/</a>'
    );
  });

  it("should keep the full stop after an address out of the link", () => {
    expect(linkedHtml("See https://a.io/x. Then more")).toBe(
      'See <a href="https://a.io/x">a.io/x</a>. Then more'
    );
  });

  it("should keep a closing bracket after an address out of the link", () => {
    expect(linkedHtml("(see https://a.io)")).toBe('(see <a href="https://a.io">a.io</a>)');
  });

  it("should end an address at a quote or an angle bracket", () => {
    expect(linkedHtml('https://a.io"x https://b.io<y')).toBe(
      '<a href="https://a.io">a.io</a>"x <a href="https://b.io">b.io</a><y'
    );
  });

  it("should link every address in the text, not only the first", () => {
    expect(linkedHtml("https://a.io and https://b.io")).toBe(
      '<a href="https://a.io">a.io</a> and <a href="https://b.io">b.io</a>'
    );
  });

  it("should leave an address that is not https as plain text", () => {
    expect(linkedHtml("http://a.io is not linked")).toBe("http://a.io is not linked");
  });

  it("should leave a bare scheme with nothing after it as plain text", () => {
    expect(linkedHtml("https:// alone")).toBe("https:// alone");
  });

  it("should escape the text around an address, the address and its shown text", () => {
    escaping.mark();

    expect(linkedHtml("See https://a.io now")).toBe(
      '«See »<a href="«https://a.io»">«a.io»</a>« now»'
    );
  });
});
