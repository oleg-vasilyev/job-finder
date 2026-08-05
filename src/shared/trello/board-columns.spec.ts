import { describe, expect, it } from "vitest";
import { COLUMNS, COLUMN_ORDER } from "#shared/trello/board-columns.ts";


const names = Object.values(COLUMNS);

describe("the Trello column contract", () => {
  it("should list every defined column in the creation order, or setup never creates it", () => {
    expect([...COLUMN_ORDER].sort()).toEqual([...names].sort());
  });

  it("should create each column once, since a repeat would make two lists of one name", () => {
    expect(new Set(COLUMN_ORDER).size).toBe(COLUMN_ORDER.length);
  });

  it("should name every column, because Trello accepts an empty list name", () => {
    for (const name of names) {
      expect(name.trim().length).toBeGreaterThan(0);
    }
  });

  it("should give every column a distinct name, or a card cannot be routed by it", () => {
    expect(new Set(names).size).toBe(names.length);
  });

  it("should open the board on the column new jobs land in", () => {
    expect(COLUMN_ORDER[0]).toBe(COLUMNS.inbox);
  });

  it("should end the board on the column finished jobs leave to", () => {
    expect(COLUMN_ORDER.at(-1)).toBe(COLUMNS.rejected);
  });
});
