import { describe, expect, it } from "vitest";
import { toTailoring } from "#application/domain/tailoring.ts";
import { CvLanguage } from "#application/domain/application-states.ts";


const reply = {
  language: "en",
  headline: "Senior Frontend Engineer",
  summary: "Ten years of Angular.",
  skills: { core: ["Angular", "TypeScript"] },
  experience: [
    {
      company: "Acme",
      title: "Lead",
      period: "2022 — Present",
      bullets: ["Led the rewrite"],
      stack: "Angular",
    },
  ],
  cover_letter: "Dear Acme,",
  form_answers: { why_us: "Because." },
};

describe("toTailoring()", () => {
  it("should read a whole reply", () => {
    expect(toTailoring(reply)).toEqual(reply);
  });

  it("should survive a reply that is not an object at all", () => {
    expect(toTailoring("I could not do that")).toEqual({
      language: CvLanguage.English,
      headline: "",
      summary: "",
      skills: {},
      experience: [],
      cover_letter: "",
      form_answers: {},
    });
  });

  it("should survive an empty reply rather than write a broken CV", () => {
    expect(toTailoring(null).headline).toBe("");
  });

  it("should keep a language the CV can be written in", () => {
    expect(toTailoring({ ...reply, language: "ru" }).language).toBe(CvLanguage.Russian);
  });

  it("should fall back to English on a language nothing can render", () => {
    expect(toTailoring({ ...reply, language: "kl" }).language).toBe(CvLanguage.English);
  });

  it("should fall back to English when the language is missing", () => {
    expect(toTailoring({ ...reply, language: undefined }).language).toBe(CvLanguage.English);
  });

  it("should read every skill group", () => {
    expect(toTailoring({ ...reply, skills: { core: ["a"], testing: ["b"] } }).skills).toEqual({
      core: ["a"],
      testing: ["b"],
    });
  });

  it("should turn a skill group that is not a list into an empty one", () => {
    expect(toTailoring({ ...reply, skills: { core: "Angular" } }).skills).toEqual({ core: [] });
  });

  it("should drop skills that came back as something other than an object", () => {
    expect(toTailoring({ ...reply, skills: ["Angular"] }).skills).toEqual({});
  });

  it("should read every role in the experience", () => {
    const two = [reply.experience[0], { ...reply.experience[0], company: "Globex" }];

    expect(toTailoring({ ...reply, experience: two }).experience).toHaveLength(2);
  });

  it("should turn experience that is not a list into an empty one", () => {
    expect(toTailoring({ ...reply, experience: "none" }).experience).toEqual([]);
  });

  it("should fill a role's missing fields rather than leave them undefined", () => {
    expect(toTailoring({ ...reply, experience: [{}] }).experience[0]).toEqual({
      company: "",
      title: "",
      period: "",
      bullets: [],
      stack: undefined,
    });
  });

  it("should leave a role's stack unset when the model wrote none", () => {
    expect(toTailoring({ ...reply, experience: [{}] }).experience[0]?.stack).toBeUndefined();
  });

  it("should turn a bullet list that is not a list into an empty one", () => {
    const experience = [{ ...reply.experience[0], bullets: "led things" }];

    expect(toTailoring({ ...reply, experience }).experience[0]?.bullets).toEqual([]);
  });

  it("should write a form answer the model sent as a number", () => {
    expect(toTailoring({ ...reply, form_answers: { notice: 30 } }).form_answers["notice"]).toBe(
      "30"
    );
  });

  it("should drop form answers that came back as a list", () => {
    expect(toTailoring({ ...reply, form_answers: ["yes"] }).form_answers).toEqual({});
  });

  it("should keep the cover letter, which is the part a person reads", () => {
    expect(toTailoring(reply).cover_letter).toBe("Dear Acme,");
  });
});
