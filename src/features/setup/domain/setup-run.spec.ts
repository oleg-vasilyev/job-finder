import { describe, expect, it, vi } from "vitest";
import { runSetup, type StepReport } from "#setup/domain/setup-run.ts";
import type { SetupStep } from "#setup/domain/setup-step.ts";


const step = (title: string, done = true): SetupStep => ({
  title,
  run: () => Promise.resolve({ done, detail: `${title} detail` }),
});

const blocker = (title: string): SetupStep => ({
  title,
  run: () => Promise.resolve({ done: false, detail: "needs you", todo: ["do this"] }),
});

const collect = async (steps: SetupStep[]) => {
  const reports: StepReport[] = [];
  const run = await runSetup(steps, (report) => reports.push(report));

  return { reports, run };
};

describe("runSetup()", () => {
  it("should report nothing stopped it when every step finishes", async () => {
    const { run } = await collect([step("one"), step("two")]);

    expect(run.stoppedAt).toBe(0);
  });

  it("should run the steps in the order they were listed", async () => {
    const { reports } = await collect([step("one"), step("two"), step("three")]);

    expect(reports.map((report) => report.title)).toEqual(["one", "two", "three"]);
  });

  it("should number the steps from one, the way a person counts", async () => {
    const { reports } = await collect([step("one"), step("two")]);

    expect(reports.map((report) => report.index)).toEqual([1, 2]);
  });

  it("should tell each report how many steps there are", async () => {
    const { reports } = await collect([step("one"), step("two"), step("three")]);

    expect(reports.map((report) => report.total)).toEqual([3, 3, 3]);
  });

  it("should carry each step's outcome into its report", async () => {
    const { reports } = await collect([step("one")]);

    expect(reports[0]?.outcome).toEqual({ done: true, detail: "one detail" });
  });

  it("should stop at the first step that blocks", async () => {
    const { run } = await collect([step("one"), blocker("two"), step("three")]);

    expect(run.stoppedAt).toBe(2);
  });

  it("should not run the steps after a blocker", async () => {
    const third = vi.fn().mockResolvedValue({ done: true, detail: "" });
    await collect([blocker("one"), { title: "two", run: third }]);

    expect(third).not.toHaveBeenCalled();
  });

  it("should still report the step that blocked", async () => {
    const { reports } = await collect([blocker("one")]);

    expect(reports.map((report) => report.title)).toEqual(["one"]);
  });

  it("should report a step as it finishes, not once the run is over", async () => {
    const seen: string[] = [];
    const watching: SetupStep = {
      title: "two",
      run: () => {
        seen.push(`before two: ${String(seen.length)}`);

        return Promise.resolve({ done: true, detail: "" });
      },
    };

    await runSetup([step("one"), watching], (report) => seen.push(`reported ${report.title}`));

    expect(seen).toEqual(["reported one", "before two: 1", "reported two"]);
  });

  it("should handle an empty wizard without stopping anywhere", async () => {
    const { run } = await collect([]);

    expect(run.stoppedAt).toBe(0);
  });

  it("should report nothing for an empty wizard", async () => {
    const { reports } = await collect([]);

    expect(reports).toEqual([]);
  });

  it("should stop at the first step when that is the one that blocks", async () => {
    const { run } = await collect([blocker("one"), step("two")]);

    expect(run.stoppedAt).toBe(1);
  });

  it("should let a step's failure escape rather than swallow it", async () => {
    const exploding: SetupStep = { title: "one", run: () => Promise.reject(new Error("boom")) };

    await expect(runSetup([exploding], () => undefined)).rejects.toThrow("boom");
  });
});
