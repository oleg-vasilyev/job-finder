import { describe, expect, it } from "vitest";
import { toFormAnswers } from "#application/domain/form-answers.ts";


describe("toFormAnswers()", () => {
  it("should read a whole answer", () => {
    expect(
      toFormAnswers([{ label: "Full name", answer: "Alex Doe", note: "from the profile" }])
    ).toEqual([{ label: "Full name", answer: "Alex Doe", note: "from the profile" }]);
  });

  it("should keep every answer, not only the first", () => {
    expect(
      toFormAnswers([
        { label: "Full name", answer: "Alex Doe" },
        { label: "Email", answer: "alex@example.com" },
      ])
    ).toHaveLength(2);
  });

  it("should leave the note unset rather than invent one", () => {
    expect(toFormAnswers([{ label: "Full name", answer: "Alex Doe" }])[0]?.note).toBeUndefined();
  });

  it("should refuse a reply that is not a list, which used to crash the comment", () => {
    expect(toFormAnswers({ label: "Full name", answer: "Alex Doe" })).toEqual([]);
  });

  it("should refuse a reply the model wrote as prose", () => {
    expect(toFormAnswers("I could not read that form.")).toEqual([]);
  });

  it("should refuse a reply that came back empty", () => {
    expect(toFormAnswers(null)).toEqual([]);
  });

  it("should drop an entry with no label, there being no field to fill", () => {
    expect(toFormAnswers([{ answer: "Alex Doe" }])).toEqual([]);
  });

  it("should keep the entries around a dropped one", () => {
    expect(toFormAnswers([{ answer: "no label" }, { label: "Email", answer: "a@b.c" }])).toEqual([
      { label: "Email", answer: "a@b.c" },
    ]);
  });

  it("should keep an answer the model left blank, the field still being on the form", () => {
    expect(toFormAnswers([{ label: "Portfolio" }])).toEqual([{ label: "Portfolio", answer: "" }]);
  });

  it("should write a number the model sent as a string", () => {
    expect(toFormAnswers([{ label: "Years", answer: 12 }])[0]?.answer).toBe("12");
  });

  it("should survive an entry that is not an object at all", () => {
    expect(toFormAnswers(["just a line"])).toEqual([]);
  });

  it("should drop a note that is not text rather than stringify it", () => {
    expect(toFormAnswers([{ label: "Years", answer: "12", note: 5 }])[0]?.note).toBeUndefined();
  });
});
