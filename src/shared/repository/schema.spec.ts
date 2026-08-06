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

    expect(statementsOf(db).filter((sql) => ADDS_A_COLUMN.test(sql))).toEqual([
      "ALTER TABLE jobs ADD COLUMN package_dir TEXT",
      "ALTER TABLE jobs ADD COLUMN applied_at TEXT",
      "ALTER TABLE jobs ADD COLUMN approval_notified_at TEXT",
    ]);
  });

  it("should keep the journal in WAL mode, so a reader does not block the writer", () => {
    const db = databaseThat(() => undefined);

    applySchema(db);

    expect(statementsOf(db)).toContain("PRAGMA journal_mode = WAL");
  });

  it("should wait on a locked database rather than fail at once", () => {
    const db = databaseThat(() => undefined);

    applySchema(db);

    expect(statementsOf(db)).toContain("PRAGMA busy_timeout = 5000");
  });

  it("should create the tables the mail monitor and the digest read", () => {
    const db = databaseThat(() => undefined);

    applySchema(db);

    const sql = statementsOf(db).join("\n");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS mail_processed");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS runs");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS bot_state");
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
