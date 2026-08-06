import { describe, expect, it } from "vitest";
import { DESCRIPTION_CHARS } from "#shared/jobs/description-cap.ts";
import { extractDescription } from "#sources/domain/linkedin-description.ts";


const page = (markup: string): string =>
  `<html><body><section><div class="show-more-less-html__markup relative">${markup}</div></section></body></html>`;


describe("extractDescription()", () => {
  it("should read the posting body out of the page", () => {
    expect(extractDescription(page("We are hiring a web engineer."))).toBe(
      "We are hiring a web engineer."
    );
  });

  it("should take the description with no markup left in it", () => {
    expect(extractDescription(page("<p>Build the app</p><ul><li>React</li></ul>"))).toBe(
      "Build the app React"
    );
  });

  it("should decode the entities LinkedIn writes into the body", () => {
    expect(extractDescription(page("R&amp;D team, 5 &gt; 3"))).toBe("R&D team, 5 > 3");
  });

  it("should collapse the whitespace the markup leaves behind", () => {
    expect(extractDescription(page("<p>Build\n\n   the   app</p>"))).toBe("Build the app");
  });

  it("should cap a description so one posting cannot bloat the database", () => {
    expect(extractDescription(page("x".repeat(9000)))).toHaveLength(DESCRIPTION_CHARS);
  });

  it("should say nothing when the page carries no posting body", () => {
    expect(extractDescription("<html><body>Sign in to continue</body></html>")).toBeNull();
  });

  it("should say nothing for an empty page", () => {
    expect(extractDescription("")).toBeNull();
  });

  it("should read an empty body as an empty description rather than as absent", () => {
    expect(extractDescription(page(""))).toBe("");
  });

  it("should find the body past the attributes LinkedIn writes after the class", () => {
    const html =
      '<div class="show-more-less-html__markup" data-max-lines="5" dir="ltr">Build the app</div>';

    expect(extractDescription(html)).toBe("Build the app");
  });

  it("should stop at the end of the body rather than run into the rest of the page", () => {
    const html = `${page("Build the app")}<div class="footer">Cookies</div>`;

    expect(extractDescription(html)).toBe("Build the app");
  });

  it("should keep a body whose own markup nests a div", () => {
    const html = `${page("<div>Build the app</div> and ship it")}<div class="footer">Cookies</div>`;

    expect(extractDescription(html)).toBe("Build the app and ship it");
  });

  it("should keep a body nesting several divs in a row", () => {
    const body = "<div>One</div><div>Two</div>Three";

    expect(extractDescription(page(body))).toBe("One Two Three");
  });

  it("should keep a body nesting a div inside a div", () => {
    const body = "<div>One<div>Two</div></div>Three";

    expect(extractDescription(page(body))).toBe("One Two Three");
  });

  it("should stop at the end of the page when the body is never closed", () => {
    const html = '<div class="show-more-less-html__markup">Build the app';

    expect(extractDescription(html)).toBe("Build the app");
  });
});
