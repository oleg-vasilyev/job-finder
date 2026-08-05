import { describe, expect, it } from "vitest";
import { extractCards } from "#sources/domain/linkedin-cards.ts";


// One card shaped the way the guest endpoint actually answers, with the class
// names it uses and the tracking parameters it appends to every link.
const card = (fields: Partial<Record<string, string>> = {}): string => `
<li>
  <div class="base-card">
    <a class="base-card__full-link" href="${fields["url"] ?? "https://www.linkedin.com/jobs/view/4055?trk=guest&refId=x"}">
      <span class="sr-only">${fields["title"] ?? "Senior Frontend Engineer"}</span>
    </a>
    <h3 class="base-search-card__title">
      ${fields["title"] ?? "Senior Frontend Engineer"}
    </h3>
    <h4 class="base-search-card__subtitle">
      <a class="hidden-nested-link" href="/company/acme">${fields["company"] ?? "Acme"}</a>
    </h4>
    <span class="job-search-card__location">${fields["location"] ?? "Tbilisi, Georgia"}</span>
    <time class="job-search-card__listdate" datetime="${fields["postedAt"] ?? "2026-08-01"}">1 day ago</time>
  </div>
</li>`;

const page = (...cards: string[]): string => `<ul class="jobs-search__results-list">${cards.join("")}</ul>`;

describe("extractCards()", () => {
  it("should read a whole card", () => {
    expect(extractCards(page(card()))[0]).toEqual({
      source: "linkedin-guest",
      title: "Senior Frontend Engineer",
      company: "Acme",
      location: "Tbilisi, Georgia",
      url: "https://www.linkedin.com/jobs/view/4055",
      postedAt: "2026-08-01",
    });
  });

  it("should cut the tracking parameters, which differ between two fetches", () => {
    expect(extractCards(page(card()))[0]?.url).toBe("https://www.linkedin.com/jobs/view/4055");
  });

  it("should leave a link with no parameters alone", () => {
    const html = page(card({ url: "https://www.linkedin.com/jobs/view/4055" }));

    expect(extractCards(html)[0]?.url).toBe("https://www.linkedin.com/jobs/view/4055");
  });

  it("should read every card on the page", () => {
    expect(extractCards(page(card(), card(), card()))).toHaveLength(3);
  });

  it("should return nothing for a page with no cards", () => {
    expect(extractCards(page())).toEqual([]);
  });

  it("should return nothing for a login wall with no cards in it", () => {
    expect(extractCards("<html><body>Sign in to continue</body></html>")).toEqual([]);
  });

  it("should decode an entity in a company name", () => {
    expect(extractCards(page(card({ company: "Black &amp; McDonald" })))[0]?.company).toBe(
      "Black & McDonald"
    );
  });

  it("should collapse the whitespace the markup wraps a title in", () => {
    expect(extractCards(page(card({ title: "Senior\n   Frontend   Engineer" })))[0]?.title).toBe(
      "Senior Frontend Engineer"
    );
  });

  it("should read a company written as plain text rather than as a link", () => {
    const html = page(`
<li>
  <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/1"></a>
  <h3 class="base-search-card__title">Engineer</h3>
  <h4 class="base-search-card__subtitle">Globex</h4>
</li>`);

    expect(extractCards(html)[0]?.company).toBe("Globex");
  });

  it("should skip a card with no link, which cannot be applied to", () => {
    const html = page(`
<li>
  <h3 class="base-search-card__title">Engineer</h3>
</li>`);

    expect(extractCards(html)).toEqual([]);
  });

  it("should skip a card with no title, which cannot be scored", () => {
    const html = page(`
<li>
  <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/1"></a>
</li>`);

    expect(extractCards(html)).toEqual([]);
  });

  it("should keep the good cards around a broken one", () => {
    const html = page(card(), "<li><h3>nothing useful</h3></li>", card());

    expect(extractCards(html)).toHaveLength(2);
  });

  it("should store an empty company rather than undefined when the card names none", () => {
    const html = page(`
<li>
  <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/1"></a>
  <h3 class="base-search-card__title">Engineer</h3>
</li>`);

    expect(extractCards(html)[0]?.company).toBe("");
  });

  it("should store an empty location the same way", () => {
    const html = page(`
<li>
  <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/1"></a>
  <h3 class="base-search-card__title">Engineer</h3>
</li>`);

    expect(extractCards(html)[0]?.location).toBe("");
  });

  it("should leave the posted date unset when the card carries no time element", () => {
    const html = page(`
<li>
  <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/1"></a>
  <h3 class="base-search-card__title">Engineer</h3>
</li>`);

    expect(extractCards(html)[0]?.postedAt).toBeUndefined();
  });

  it("should tag every card with the source it came from", () => {
    expect(extractCards(page(card()))[0]?.source).toBe("linkedin-guest");
  });

  // Real cards carry more than one class and more attributes after it. A
  // pattern that only works on the tidied-down version of the markup passes
  // every test here and finds nothing in production.
  describe("against the markup as LinkedIn actually ships it", () => {
    const realistic = `
<li class="jobs-search-results__list-item occludable-update">
  <div class="base-card relative job-search-card" data-entity-urn="urn:li:jobPosting:4055">
    <a class="base-card__full-link absolute" data-tracking-control-name="public_jobs_jserp" href="https://www.linkedin.com/jobs/view/4055?position=1&amp;trk=guest">
      <span class="sr-only">Senior Frontend Engineer</span>
    </a>
    <h3 class="base-search-card__title job-title" data-test="title">
      Senior Frontend Engineer
    </h3>
    <h4 class="base-search-card__subtitle org" data-test="company">
      <a class="hidden-nested-link" data-tracking-control-name="x" href="/company/acme">Acme</a>
    </h4>
    <span class="job-search-card__location location" data-test="location">Tbilisi, Georgia</span>
    <time class="job-search-card__listdate" datetime="2026-08-01">1 day ago</time>
  </div>
</li>`;

    it("should find a card whose li tag carries classes of its own", () => {
      expect(extractCards(page(realistic))).toHaveLength(1);
    });

    it("should read the title past the second class and the extra attributes", () => {
      expect(extractCards(page(realistic))[0]?.title).toBe("Senior Frontend Engineer");
    });

    it("should read the company past them too", () => {
      expect(extractCards(page(realistic))[0]?.company).toBe("Acme");
    });

    it("should read the location past them too", () => {
      expect(extractCards(page(realistic))[0]?.location).toBe("Tbilisi, Georgia");
    });

    it("should read the link past the attributes that precede href", () => {
      expect(extractCards(page(realistic))[0]?.url).toBe(
        "https://www.linkedin.com/jobs/view/4055"
      );
    });

    it("should read a company written as plain text past its extra classes", () => {
      const html = page(`
<li class="result">
  <a class="base-card__full-link x" data-x="1" href="https://www.linkedin.com/jobs/view/1"></a>
  <h3 class="base-search-card__title y" data-y="1">Engineer</h3>
  <h4 class="base-search-card__subtitle z" data-z="1">Globex</h4>
</li>`);

      expect(extractCards(html)[0]?.company).toBe("Globex");
    });

    it("should keep the spaces inside a plain-text company of several words", () => {
      const html = page(`
<li class="result">
  <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/1"></a>
  <h3 class="base-search-card__title">Engineer</h3>
  <h4 class="base-search-card__subtitle">Globex Research Group</h4>
</li>`);

      expect(extractCards(html)[0]?.company).toBe("Globex Research Group");
    });
  });
});
