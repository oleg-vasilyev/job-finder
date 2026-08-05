import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadEnv, requireEnv, rootDir } from "#shared/config/env.ts";


describe("loadEnv()", () => {
  it("should copy the values it is given", () => {
    expect(loadEnv({ TELEGRAM_BOT_TOKEN: "abc" })).toStrictEqual({ TELEGRAM_BOT_TOKEN: "abc" });
  });

  // toEqual treats a key holding undefined as absent, so it cannot tell a
  // dropped key from a kept one — the whole job of this function.
  it("should drop a key whose value is undefined, so requireEnv can trust the type", () => {
    expect(Object.keys(loadEnv({ SET: "yes", UNSET: undefined }))).toEqual(["SET"]);
  });

  it("should keep the value of every key it did not drop", () => {
    expect(loadEnv({ SET: "yes", UNSET: undefined })).toStrictEqual({ SET: "yes" });
  });

  it("should keep an empty string, which is a value the user wrote", () => {
    expect(Object.keys(loadEnv({ CHROME_PATH: "" }))).toEqual(["CHROME_PATH"]);
  });

  it("should return nothing when given nothing", () => {
    expect(loadEnv({})).toStrictEqual({});
  });

  it("should read process.env when no source is given", () => {
    process.env["JOB_FINDER_SPEC_KEY"] = "present";

    expect(loadEnv()["JOB_FINDER_SPEC_KEY"]).toBe("present");

    delete process.env["JOB_FINDER_SPEC_KEY"];
  });
});

describe("requireEnv()", () => {
  it("should return the value when it is there", () => {
    expect(requireEnv({ TRELLO_TOKEN: "t" }, "TRELLO_TOKEN")).toBe("t");
  });

  it("should refuse a missing key rather than pass undefined to an API", () => {
    expect(() => requireEnv({}, "TRELLO_TOKEN")).toThrow("TRELLO_TOKEN");
  });

  it("should refuse an empty value, which is a key the user left blank", () => {
    expect(() => requireEnv({ TRELLO_TOKEN: "" }, "TRELLO_TOKEN")).toThrow("TRELLO_TOKEN");
  });

  it("should name the file the user has to fix", () => {
    expect(() => requireEnv({}, "TRELLO_TOKEN")).toThrow(".env");
  });
});

describe("rootDir", () => {
  it("should point at the project root, which is where every path is resolved from", () => {
    expect(existsSync(resolve(rootDir, "package.json"))).toBe(true);
  });

  it("should be the folder holding src/, not a folder inside it", () => {
    expect(existsSync(resolve(rootDir, "src", "shared", "config", "env.ts"))).toBe(true);
  });
});
