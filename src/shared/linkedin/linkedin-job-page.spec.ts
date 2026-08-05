import { describe, expect, it } from "vitest";
import { jobPageUrl, parseJobPage } from "#shared/linkedin/linkedin-job-page.ts";


const DESCRIPTION_CHARS = 8000;

const jobPage = (fields: Partial<Record<string, string>> = {}): string => `
<html><body>
  <section class="top-card-layout">
    <h1 class="top-card-layout__title">${fields["title"] ?? "Senior Frontend Engineer"}</h1>
    <a class="topcard__org-name-link" href="/company/acme">${fields["company"] ?? "Acme"}</a>
    <span class="topcard__flavor topcard__flavor--bullet">${fields["location"] ?? "Tbilisi, Georgia"}</span>
  </section>
  <div class="show-more-less-html__markup">${fields["description"] ?? "<p>Build   things</p>"}</div>
</body></html>`;

describe("jobPageUrl()", () => {
  it("should build the public page for a job id", () => {
    expect(jobPageUrl("4055")).toBe("https://www.linkedin.com/jobs/view/4055/");
  });

  it("should keep the trailing slash, which LinkedIn redirects to anyway", () => {
    expect(jobPageUrl("4055").endsWith("/")).toBe(true);
  });
});

describe("parseJobPage()", () => {
  it("should read a whole page", () => {
    expect(parseJobPage(jobPage(), "4055")).toEqual({
      source: "linkedin-alert",
      sourceId: "4055",
      title: "Senior Frontend Engineer",
      company: "Acme",
      location: "Tbilisi, Georgia",
      url: "https://www.linkedin.com/jobs/view/4055/",
      description: "Build things",
    });
  });

  it("should tag the job with the source that found it", () => {
    expect(parseJobPage(jobPage(), "4055")?.source).toBe("linkedin-alert");
  });

  it("should keep the job id, so the same posting is recognised later", () => {
    expect(parseJobPage(jobPage(), "9999")?.sourceId).toBe("9999");
  });

  it("should point the url at the job it parsed, not at the one it was told about", () => {
    expect(parseJobPage(jobPage(), "9999")?.url).toBe("https://www.linkedin.com/jobs/view/9999/");
  });

  it("should refuse a login wall, which arrives with the same status as a job", () => {
    expect(parseJobPage("<html><body>Sign in to continue</body></html>", "4055")).toBeNull();
  });

  it("should refuse an expired posting page with no title on it", () => {
    expect(parseJobPage("<html><body><h2>No longer accepting applications</h2></body></html>", "1")).toBeNull();
  });

  it("should fall back to the h1 when the card class is missing", () => {
    const html = "<html><body><h1>Frontend Lead</h1></body></html>";

    expect(parseJobPage(html, "1")?.title).toBe("Frontend Lead");
  });

  it("should prefer the card title over a page heading when both are there", () => {
    const html = `<h1>Jobs at Acme</h1>${jobPage()}`;

    expect(parseJobPage(html, "1")?.title).toBe("Senior Frontend Engineer");
  });

  it("should decode an entity in a company name", () => {
    expect(parseJobPage(jobPage({ company: "Black &amp; McDonald" }), "1")?.company).toBe(
      "Black & McDonald"
    );
  });

  it("should collapse the whitespace the markup wraps a title in", () => {
    expect(parseJobPage(jobPage({ title: "Senior\n  Frontend  Engineer" }), "1")?.title).toBe(
      "Senior Frontend Engineer"
    );
  });

  it("should strip the markup out of the description", () => {
    const parsed = parseJobPage(jobPage({ description: "<ul><li>One</li><li>Two</li></ul>" }), "1");

    expect(parsed?.description).toBe("One Two");
  });

  it("should keep an encoded angle bracket in the description as text", () => {
    const parsed = parseJobPage(jobPage({ description: "Use &lt;canvas&gt; here" }), "1");

    expect(parsed?.description).toBe("Use <canvas> here");
  });

  it("should store an empty description when the page carries none", () => {
    const html = "<html><body><h1>Frontend Lead</h1></body></html>";

    expect(parseJobPage(html, "1")?.description).toBe("");
  });

  it("should cap the description so one posting cannot bloat the database", () => {
    const parsed = parseJobPage(jobPage({ description: "x".repeat(9000) }), "1");

    expect(parsed?.description).toHaveLength(DESCRIPTION_CHARS);
  });

  it("should store an empty company when the page names none", () => {
    const html = "<html><body><h1>Frontend Lead</h1></body></html>";

    expect(parseJobPage(html, "1")?.company).toBe("");
  });

  it("should store an empty location when the page states none", () => {
    const html = "<html><body><h1>Frontend Lead</h1></body></html>";

    expect(parseJobPage(html, "1")?.location).toBe("");
  });

  // The real page carries several classes on each element and attributes after
  // them. A pattern that only works on the tidied-down markup passes every test
  // above and finds nothing in production.
  describe("against the markup as LinkedIn actually ships it", () => {
    const realistic = `
<html><body>
  <section class="top-card-layout container-lined">
    <h1 class="top-card-layout__title font-sans" data-test="title">Senior Frontend Engineer</h1>
    <a class="topcard__org-name-link topcard__flavor" data-tracking="x" href="/company/acme">Acme</a>
    <span class="topcard__flavor topcard__flavor--bullet extra" data-test="loc">Tbilisi, Georgia</span>
  </section>
  <div class="show-more-less-html__markup relative" data-test="description"><p>Build things</p></div>
</body></html>`;

    it("should read the title past the second class and the extra attributes", () => {
      expect(parseJobPage(realistic, "1")?.title).toBe("Senior Frontend Engineer");
    });

    it("should read the company past them too", () => {
      expect(parseJobPage(realistic, "1")?.company).toBe("Acme");
    });

    it("should read the location past them too", () => {
      expect(parseJobPage(realistic, "1")?.location).toBe("Tbilisi, Georgia");
    });

    it("should read the description past them too", () => {
      expect(parseJobPage(realistic, "1")?.description).toBe("Build things");
    });

    it("should read an h1 that carries attributes when the card class is missing", () => {
      const html = '<html><body><h1 class="headline" id="t">Frontend Lead</h1></body></html>';

      expect(parseJobPage(html, "1")?.title).toBe("Frontend Lead");
    });
  });
});
