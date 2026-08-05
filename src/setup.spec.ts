import { beforeEach, describe, expect, it, vi } from "vitest";


const sayAllSpy = vi.fn();
const saySpy = vi.fn();
const runSetupSpy = vi.fn<(steps: unknown, report: (line: unknown) => void) => Promise<unknown>>();
const stepLinesSpy = vi.fn<(report: unknown) => string[]>();
const headingLinesSpy = vi.fn<(title: string) => string[]>();
const closingLinesSpy = vi.fn<(stoppedAt: number) => string[]>();
const exitSpy = vi.fn();

vi.mock("#setup/io/console.ts", () => ({
  say: (line?: string) => saySpy(line),
  sayAll: (lines: string[]) => sayAllSpy(lines),
}));

vi.mock("#setup/domain/setup-run.ts", () => ({
  runSetup: (steps: unknown, report: (line: unknown) => void) => runSetupSpy(steps, report),
}));

vi.mock("#setup/render/setup-report.ts", () => ({
  stepLines: (report: unknown) => stepLinesSpy(report),
  headingLines: (title: string) => headingLinesSpy(title),
  closingLines: (stoppedAt: number) => closingLinesSpy(stoppedAt),
}));

vi.mock("#setup/steps.ts", () => ({ setupSteps: [{ title: "Node" }] }));

vi.mock("#setup/copy.en.ts", () => ({
  copy: { title: "job-finder setup", needsTerminal: ["Open a real terminal."] },
}));

// The real process.exit never returns, so the stub throws: a case asserting
// that nothing ran after the guard would otherwise be asserting about code
// that only this spec can reach.
const EXITED = "process.exit";

const wizardOn = async (isTTY: boolean): Promise<void> => {
  vi.resetModules();
  vi.stubGlobal("process", {
    ...process,
    stdin: { isTTY },
    exit: (code: number) => {
      exitSpy(code);

      throw new Error(EXITED);
    },
  });

  try {
    await import("#app/setup.ts");
  } catch (error) {
    if ((error as Error).message !== EXITED) {
      throw error;
    }
  }
};

const UNFINISHED = 1;


describe("the setup wizard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();

    runSetupSpy.mockResolvedValue({ stoppedAt: 0 });
    headingLinesSpy.mockReturnValue(["heading"]);
    closingLinesSpy.mockReturnValue(["closing"]);
    stepLinesSpy.mockReturnValue(["step"]);
  });

  describe("without a terminal", () => {
    it("should say a real terminal is needed rather than fail obscurely", async () => {
      await wizardOn(false);

      expect(sayAllSpy).toHaveBeenCalledWith(["Open a real terminal."]);
    });

    it("should leave with the code a shell reads as unfinished", async () => {
      await wizardOn(false);

      expect(exitSpy).toHaveBeenCalledWith(UNFINISHED);
    });

    it("should not start the steps, which would prompt into a closed stdin", async () => {
      await wizardOn(false);

      expect(runSetupSpy).not.toHaveBeenCalled();
    });
  });

  describe("in a terminal", () => {
    it("should head the run with the wizard's own title", async () => {
      await wizardOn(true);

      expect(headingLinesSpy).toHaveBeenCalledWith("job-finder setup");
      expect(sayAllSpy).toHaveBeenCalledWith(["heading"]);
    });

    it("should drive the configured steps", async () => {
      await wizardOn(true);

      expect(runSetupSpy.mock.calls[0]?.[0]).toEqual([{ title: "Node" }]);
    });

    it("should print each step as it finishes, not all of them at the end", async () => {
      runSetupSpy.mockImplementation(async (_steps, report) => {
        report({ index: 1, title: "Node" });
        expect(sayAllSpy).toHaveBeenCalledWith(["step"]);

        return Promise.resolve({ stoppedAt: 0 });
      });

      await wizardOn(true);

      expect(stepLinesSpy).toHaveBeenCalledWith({ index: 1, title: "Node" });
    });

    it("should close with what the run came to", async () => {
      await wizardOn(true);

      expect(closingLinesSpy).toHaveBeenCalledWith(0);
      expect(sayAllSpy).toHaveBeenCalledWith(["closing"]);
    });

    it("should leave quietly when every step finished", async () => {
      await wizardOn(true);

      expect(exitSpy).not.toHaveBeenCalled();
    });

    it("should leave unfinished when a step blocked, so a script can tell", async () => {
      const BLOCKED_AT = 3;
      runSetupSpy.mockResolvedValue({ stoppedAt: BLOCKED_AT });

      await wizardOn(true);

      expect(exitSpy).toHaveBeenCalledWith(UNFINISHED);
    });

    it("should say which step blocked before leaving", async () => {
      const BLOCKED_AT = 3;
      runSetupSpy.mockResolvedValue({ stoppedAt: BLOCKED_AT });

      await wizardOn(true);

      expect(closingLinesSpy).toHaveBeenCalledWith(BLOCKED_AT);
    });
  });
});
