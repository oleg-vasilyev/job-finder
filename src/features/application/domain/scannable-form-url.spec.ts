import { describe, expect, it } from "vitest";
import { scannableFormUrl } from "#application/domain/scannable-form-url.ts";


describe("scannableFormUrl()", () => {
  it("should scan a Greenhouse posting where it stands", () => {
    expect(scannableFormUrl("https://boards.greenhouse.io/acme/jobs/4055")).toBe(
      "https://boards.greenhouse.io/acme/jobs/4055"
    );
  });

  it("should send a Lever posting to its apply page", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/4055")).toBe(
      "https://jobs.lever.co/acme/4055/apply"
    );
  });

  it("should recognise Lever's European host too", () => {
    expect(scannableFormUrl("https://jobs.eu.lever.co/acme/4055")).toBe(
      "https://jobs.eu.lever.co/acme/4055/apply"
    );
  });

  it("should not append a second apply segment to a Lever apply URL", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/4055/apply")).toBe(
      "https://jobs.lever.co/acme/4055/apply"
    );
  });

  it("should tolerate the trailing slash Lever links sometimes carry", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/4055/apply/")).toBe(
      "https://jobs.lever.co/acme/4055/apply"
    );
  });

  it("should strip an apply segment only at the end, not one inside the path", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/apply-now/4055")).toBe(
      "https://jobs.lever.co/acme/apply-now/4055/apply"
    );
  });

  it("should send an Ashby posting to its application page", () => {
    expect(scannableFormUrl("https://jobs.ashbyhq.com/acme/4055")).toBe(
      "https://jobs.ashbyhq.com/acme/4055/application"
    );
  });

  it("should not append a second application segment to an Ashby form URL", () => {
    expect(scannableFormUrl("https://jobs.ashbyhq.com/acme/4055/application")).toBe(
      "https://jobs.ashbyhq.com/acme/4055/application"
    );
  });

  it("should put a Lever apply segment before the query, not after it", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/4055?utm=feed")).toBe(
      "https://jobs.lever.co/acme/4055/apply?utm=feed"
    );
  });

  it("should put an Ashby application segment before the query too", () => {
    expect(scannableFormUrl("https://jobs.ashbyhq.com/acme/4055?source=x")).toBe(
      "https://jobs.ashbyhq.com/acme/4055/application?source=x"
    );
  });

  it("should recognise a Lever apply page that carries a query", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/4055/apply?utm=feed")).toBe(
      "https://jobs.lever.co/acme/4055/apply?utm=feed"
    );
  });

  it("should recognise an Ashby application page that carries a query", () => {
    expect(scannableFormUrl("https://jobs.ashbyhq.com/acme/4055/application?source=x")).toBe(
      "https://jobs.ashbyhq.com/acme/4055/application?source=x"
    );
  });

  it("should keep a fragment on the far side of the rewrite as well", () => {
    expect(scannableFormUrl("https://jobs.lever.co/acme/4055#details")).toBe(
      "https://jobs.lever.co/acme/4055/apply#details"
    );
  });

  it("should refuse LinkedIn, which needs a session", () => {
    expect(scannableFormUrl("https://www.linkedin.com/jobs/view/4055/")).toBeNull();
  });

  it("should refuse a company's own careers page", () => {
    expect(scannableFormUrl("https://acme.com/careers/4055")).toBeNull();
  });

  it("should refuse Workday", () => {
    expect(scannableFormUrl("https://acme.wd1.myworkdayjobs.com/en-US/careers/job/4055")).toBeNull();
  });

  it("should not mistake a lever mention outside the host for a Lever posting", () => {
    expect(scannableFormUrl("https://acme.com/lever.co/4055")).toBeNull();
  });

  it("should refuse an empty URL", () => {
    expect(scannableFormUrl("")).toBeNull();
  });
});
