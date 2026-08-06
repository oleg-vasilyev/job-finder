import { describe, expect, it } from "vitest";
import {
  attachmentsOf,
  cardIdsOf,
  idOf,
  shortUrlOf,
} from "#shared/trello/trello-answers.ts";


describe("idOf()", () => {
  it("should read the id Trello answers a creation with", () => {
    expect(idOf({ id: "card-1", name: "Frontend Engineer" })).toBe("card-1");
  });

  it("should read an answer with no id as none, rather than store undefined", () => {
    expect(idOf({ name: "Frontend Engineer" })).toBe("");
  });

  it("should read an answer that is not an object as no id", () => {
    expect(idOf("unauthorized")).toBe("");
  });
});

describe("shortUrlOf()", () => {
  it("should read the link that opens the card in the phone app", () => {
    expect(shortUrlOf({ shortUrl: "https://trello.com/c/abc" })).toBe("https://trello.com/c/abc");
  });

  it("should read a card with no short url as none", () => {
    expect(shortUrlOf({ id: "card-1" })).toBe("");
  });
});

describe("cardIdsOf()", () => {
  it("should read the ids of a column's cards", () => {
    expect(cardIdsOf([{ id: "card-1" }, { id: "card-2" }])).toEqual(["card-1", "card-2"]);
  });

  it("should read an empty column as no cards", () => {
    expect(cardIdsOf([])).toEqual([]);
  });

  it("should drop a card Trello answered with no id", () => {
    expect(cardIdsOf([{ id: "card-1" }, { name: "no id" }])).toEqual(["card-1"]);
  });

  it("should read an answer that is not a list as no cards", () => {
    expect(cardIdsOf({ message: "unauthorized" })).toEqual([]);
  });
});

describe("attachmentsOf()", () => {
  it("should read what is on a card", () => {
    expect(attachmentsOf([{ id: "att-1", name: "cv.pdf" }])).toEqual([
      { id: "att-1", name: "cv.pdf" },
    ]);
  });

  it("should read an attachment with no name as an empty one, which matches no suffix", () => {
    expect(attachmentsOf([{ id: "att-1" }])).toEqual([{ id: "att-1", name: "" }]);
  });

  it("should read an answer that is not a list as nothing attached", () => {
    expect(attachmentsOf(null)).toEqual([]);
  });
});
