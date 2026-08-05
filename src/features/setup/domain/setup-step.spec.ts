import { describe, expect, it } from "vitest";
import { blocked, finished } from "#setup/domain/setup-step.ts";


describe("finished()", () => {
  it("should mark the step done", () => {
    expect(finished("Node 24.13.0").done).toBe(true);
  });

  it("should carry what the step found", () => {
    expect(finished("Node 24.13.0").detail).toBe("Node 24.13.0");
  });

  it("should give a finished step nothing to do", () => {
    expect(finished("Node 24.13.0").todo).toBeUndefined();
  });
});

describe("blocked()", () => {
  it("should mark the step unfinished", () => {
    expect(blocked("too old", ["upgrade"]).done).toBe(false);
  });

  it("should carry what stopped it", () => {
    expect(blocked("too old", ["upgrade"]).detail).toBe("too old");
  });

  it("should carry the list of things to do about it", () => {
    expect(blocked("too old", ["upgrade", "run setup again"]).todo).toEqual([
      "upgrade",
      "run setup again",
    ]);
  });

  it("should accept a blocker with nothing to do, though there is rarely one", () => {
    expect(blocked("too old", []).todo).toEqual([]);
  });
});
