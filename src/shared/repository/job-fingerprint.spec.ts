import { describe, expect, it } from "vitest";
import { fingerprint } from "#shared/repository/job-fingerprint.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const jobWith = (fields: Partial<RawJob>): RawJob => ({
  source: "remotive",
  title: "Frontend Engineer",
  company: "Acme",
  url: "https://boards.greenhouse.io/acme/jobs/1",
  ...fields,
});

describe("fingerprint()", () => {
  it("should join the company and the title, so both have to match", () => {
    expect(fingerprint(jobWith({}))).toBe("acme|frontend engineer");
  });

  it("should ignore case, because sources capitalise the same job differently", () => {
    expect(fingerprint(jobWith({ company: "ACME", title: "FRONTEND ENGINEER" }))).toBe(
      fingerprint(jobWith({}))
    );
  });

  it("should ignore padding, because a scraped title carries it", () => {
    expect(fingerprint(jobWith({ title: "  Frontend Engineer  " }))).toBe(fingerprint(jobWith({})));
  });

  it("should collapse runs of whitespace, so a line break does not make a new job", () => {
    expect(fingerprint(jobWith({ title: "Frontend\n  Engineer" }))).toBe(fingerprint(jobWith({})));
  });

  it("should tell two roles at one company apart", () => {
    expect(fingerprint(jobWith({ title: "Backend Engineer" }))).not.toBe(fingerprint(jobWith({})));
  });

  it("should tell the same role at two companies apart", () => {
    expect(fingerprint(jobWith({ company: "Globex" }))).not.toBe(fingerprint(jobWith({})));
  });

  it("should fall back to the host when the posting names no company", () => {
    expect(fingerprint(jobWith({ company: "" }))).toBe("boards.greenhouse.io|frontend engineer");
  });

  it("should fall back to the host when the company is only whitespace", () => {
    expect(fingerprint(jobWith({ company: "   " }))).toBe(
      "boards.greenhouse.io|frontend engineer"
    );
  });

  it("should fall back to the url itself when it is not a url the parser accepts", () => {
    expect(fingerprint(jobWith({ company: "", url: "not a url" }))).toBe(
      "not a url|frontend engineer"
    );
  });

  it("should still tell two such postings apart by their url", () => {
    expect(fingerprint(jobWith({ company: "", url: "job-a" }))).not.toBe(
      fingerprint(jobWith({ company: "", url: "job-b" }))
    );
  });

  it("should separate the two halves, or 'Ac' + 'me…' would collide with 'Acme' + '…'", () => {
    expect(fingerprint(jobWith({ company: "Ac", title: "me x" }))).not.toBe(
      fingerprint(jobWith({ company: "Acme", title: "x" }))
    );
  });
});
