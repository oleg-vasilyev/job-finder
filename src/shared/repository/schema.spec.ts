import { describe, expect, it, vi } from "vitest";
import { applySchema } from "#shared/repository/schema.ts";
import type { DatabaseSync } from "node:sqlite";


const ADDS_A_COLUMN = /ADD COLUMN/;

const databaseThat = (refuse: (sql: string) => void): DatabaseSync => {
  const exec = vi.fn((sql: string) => {
    refuse(sql);
  });

  return { exec } as unknown as DatabaseSync;
};

const statementsOf = (db: DatabaseSync): string[] =>
  vi.mocked(db.exec).mock.calls.map(([sql]) => String(sql));

describe("applySchema()", () => {
  it("should create the tables the app reads", () => {
    const db = databaseThat(() => undefined);

    applySchema(db);

    expect(statementsOf(db).join("\n")).toContain("CREATE TABLE IF NOT EXISTS jobs");
  });

  it("should add the columns a later version introduced", () => {
    const db = databaseThat(() => undefined);

    applySchema(db);

    expect(statementsOf(db).filter((sql) => ADDS_A_COLUMN.test(sql))).toHaveLength(3);
  });

  it("should carry on when a column is already there, which is every run after the first", () => {
    const db = databaseThat((sql) => {
      if (ADDS_A_COLUMN.test(sql)) {
        throw new Error("SqliteError: duplicate column name: package_dir");
      }
    });

    expect(() => {
      applySchema(db);
    }).not.toThrow();
  });

  it("should refuse a database it cannot alter, rather than fail later as a missing column", () => {
    const db = databaseThat((sql) => {
      if (ADDS_A_COLUMN.test(sql)) {
        throw new Error("SqliteError: database is locked");
      }
    });

    expect(() => {
      applySchema(db);
    }).toThrow("database is locked");
  });
});
