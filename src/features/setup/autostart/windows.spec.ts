import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";


const env = new EnvStub();
const execFileSyncSpy = vi.fn();
const confirmSpy = vi.fn<(question: string) => Promise<boolean>>();
const saySpy = vi.fn();

vi.mock("node:child_process", () => ({
  execFileSync: (file: string, args: string[], options: unknown) =>
    execFileSyncSpy(file, args, options),
}));

vi.mock("#shared/config/env.ts", () => env.module);

vi.mock("#setup/io/console.ts", () => ({
  say: (line?: string) => saySpy(line),
  confirm: (question: string) => confirmSpy(question),
}));

const { windowsAutostart } = await import("#setup/autostart/windows.ts");

const TASK_NAME = "JobFinder Telegram Listener";
const LEGACY_TASK_NAME = "JobFinder Pipeline";

const argsOf = (call: number): string[] =>
  (execFileSyncSpy.mock.calls[call]?.[1] as string[] | undefined) ?? [];


describe("windowsAutostart", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    execFileSyncSpy.mockReturnValue("");
    confirmSpy.mockResolvedValue(false);
  });

  it("should name Task Scheduler as what it registers with", () => {
    expect(windowsAutostart.mechanism).toBe("Windows Task Scheduler");
  });

  describe("isInstalled()", () => {
    it("should ask Task Scheduler for the listener task by name", () => {
      windowsAutostart.isInstalled();

      expect(execFileSyncSpy.mock.calls[0]).toEqual([
        "schtasks",
        ["/query", "/tn", TASK_NAME],
        { stdio: "ignore" },
      ]);
    });

    it("should call the task installed when Task Scheduler knows it", () => {
      expect(windowsAutostart.isInstalled()).toBe(true);
    });

    it("should call it absent when Task Scheduler does not", () => {
      execFileSyncSpy.mockImplementation(() => {
        throw new Error("ERROR: The system cannot find the file specified.");
      });

      expect(windowsAutostart.isInstalled()).toBe(false);
    });
  });

  describe("install()", () => {
    it("should register the task through the project's own PowerShell script", async () => {
      await windowsAutostart.install();

      expect(execFileSyncSpy.mock.calls[0]?.[0]).toBe("powershell");
      expect(argsOf(0)[3]).toMatch(/scripts[\\/]register-listener\.ps1$/);
    });

    it("should build that path from the project root rather than the current folder", async () => {
      await windowsAutostart.install();

      expect(argsOf(0)[3]).toMatch(/project[\\/]scripts[\\/]/);
    });

    it("should bypass the execution policy, which blocks an unsigned script", async () => {
      await windowsAutostart.install();

      expect(argsOf(0).slice(0, 3)).toEqual(["-ExecutionPolicy", "Bypass", "-File"]);
    });

    it("should hide the console window when the user asked for that", async () => {
      confirmSpy.mockResolvedValue(true);

      await windowsAutostart.install();

      expect(argsOf(0).slice(4)).toEqual(["-Hidden"]);
    });

    it("should pass nothing else when the user left the window visible", async () => {
      await windowsAutostart.install();

      expect(argsOf(0).slice(4)).toEqual([]);
    });

    it("should ask about the window in words the user can answer", async () => {
      await windowsAutostart.install();

      expect(confirmSpy).toHaveBeenCalledWith("  Hide the console window?");
    });

    it("should explain both choices before asking", async () => {
      await windowsAutostart.install();

      const printed = saySpy.mock.calls.map((call) => String(call[0] ?? ""));
      expect(printed.some((line) => line.includes("console window"))).toBe(true);
      expect(printed.some((line) => line.includes("bot.log"))).toBe(true);
    });

    it("should let the script write straight to the terminal it was started from", async () => {
      await windowsAutostart.install();

      expect(execFileSyncSpy.mock.calls[0]?.[2]).toEqual({ stdio: "inherit" });
    });
  });

  describe("removeLegacySearchTask()", () => {
    it("should look for the separate search task older installs registered", () => {
      windowsAutostart.removeLegacySearchTask();

      expect(execFileSyncSpy.mock.calls[0]).toEqual([
        "schtasks",
        ["/query", "/tn", LEGACY_TASK_NAME],
        { stdio: "ignore" },
      ]);
    });

    it("should delete it when it is there, the bot now scheduling its own searches", () => {
      windowsAutostart.removeLegacySearchTask();

      expect(execFileSyncSpy.mock.calls[1]).toEqual([
        "schtasks",
        ["/delete", "/tn", LEGACY_TASK_NAME, "/f"],
        { stdio: "ignore" },
      ]);
    });

    it("should report that it removed one", () => {
      expect(windowsAutostart.removeLegacySearchTask()).toBe(true);
    });

    it("should report nothing removed when there was no such task", () => {
      execFileSyncSpy.mockImplementation(() => {
        throw new Error("ERROR: The system cannot find the file specified.");
      });

      expect(windowsAutostart.removeLegacySearchTask()).toBe(false);
    });

    it("should not try to delete a task it could not find", () => {
      execFileSyncSpy.mockImplementation(() => {
        throw new Error("ERROR: The system cannot find the file specified.");
      });

      windowsAutostart.removeLegacySearchTask();

      expect(execFileSyncSpy).toHaveBeenCalledTimes(1);
    });
  });
});
