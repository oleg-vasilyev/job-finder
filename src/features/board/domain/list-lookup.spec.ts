import { describe, expect, it } from "vitest";
import { requireListId } from "#board/domain/list-lookup.ts";


const lists = [
  { id: "list-1", name: "Inbox" },
  { id: "list-2", name: "Review" },
  { id: "list-3", name: "Ready to approve" },
];

describe("requireListId()", () => {
  it("should find a column by its name", () => {
    expect(requireListId(lists, "Review")).toBe("list-2");
  });

  it("should find the first column", () => {
    expect(requireListId(lists, "Inbox")).toBe("list-1");
  });

  it("should find the last column", () => {
    expect(requireListId(lists, "Ready to approve")).toBe("list-3");
  });

  it("should refuse a column the board does not have", () => {
    expect(() => requireListId(lists, "Offer")).toThrow(
      'Trello list "Offer" not found on board'
    );
  });

  it("should refuse when the board has no columns at all", () => {
    expect(() => requireListId([], "Inbox")).toThrow('Trello list "Inbox" not found on board');
  });

  it("should match the name exactly, since a near miss files the card wrongly", () => {
    expect(() => requireListId(lists, "inbox")).toThrow();
  });

  it("should take the first of two columns sharing a name", () => {
    const duplicated = [
      { id: "list-1", name: "Inbox" },
      { id: "list-9", name: "Inbox" },
    ];

    expect(requireListId(duplicated, "Inbox")).toBe("list-1");
  });
});
