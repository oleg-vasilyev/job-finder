import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import type { Alerts } from "#bot/io/warnings/alerts.ts";


const env = new EnvStub();
const logger = new LoggerStub();

const spawnSpy = vi.fn();

vi.mock("node:child_process", () => ({ spawn: (...args: unknown[]) => spawnSpy(...args) }));

vi.mock("#shared/config/env.ts", () => env.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

const { createPipelineRunner } = await import("#bot/io/pipeline-run.ts");

const alerts = {
  alert: vi.fn(),
  noteSuccess: vi.fn(),
  noteFailure: vi.fn(),
} as unknown as Alerts;

interface FakeChild {
  pid: number;
  exitCode: number | null;
  signalCode: string | null;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
}

const handlers = new Map<string, (...args: unknown[]) => void>();

const child = (fields: Partial<FakeChild> = {}): FakeChild => ({
  pid: 4242,
  exitCode: null,
  signalCode: null,
  on: (event, handler) => {
    handlers.set(event, handler);
  },
  ...fields,
});

describe("createPipelineRunner()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    handlers.clear();

    spawnSpy.mockReturnValue(child());
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#bot/io/pipeline-run.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("pipeline-run");
  });

  it("should report nothing running before the first start", () => {
    expect(createPipelineRunner(alerts).isRunning()).toBe(false);
  });

  it("should run the pipeline entry with this same Node", () => {
    createPipelineRunner(alerts).start();

    expect(spawnSpy.mock.calls[0]?.[0]).toBe(process.execPath);
  });

  it("should run the pipeline entry out of the project", () => {
    createPipelineRunner(alerts).start();

    expect(spawnSpy.mock.calls[0]?.[1]).toEqual([
      expect.stringMatching(/project[\\/]src[\\/]run\.ts$/),
    ]);
  });

  it("should run it from the project root, so relative paths resolve", () => {
    createPipelineRunner(alerts).start();

    expect(spawnSpy.mock.calls[0]?.[2]).toEqual({ cwd: "/project", stdio: "inherit" });
  });

  it("should say it started, with the process it started", () => {
    createPipelineRunner(alerts).start();

    expect(logger.infoSpy).toHaveBeenCalledWith("started (pid 4242)");
  });

  it("should report a live run as running", () => {
    const runner = createPipelineRunner(alerts);
    runner.start();

    expect(runner.isRunning()).toBe(true);
  });

  it("should report a finished run as no longer running", () => {
    spawnSpy.mockReturnValue(child({ exitCode: 0 }));
    const runner = createPipelineRunner(alerts);
    runner.start();

    expect(runner.isRunning()).toBe(false);
  });

  it("should report a killed run as no longer running", () => {
    spawnSpy.mockReturnValue(child({ signalCode: "SIGTERM" }));
    const runner = createPipelineRunner(alerts);
    runner.start();

    expect(runner.isRunning()).toBe(false);
  });

  it("should not start a second run over a live one", () => {
    const runner = createPipelineRunner(alerts);
    runner.start();
    runner.start();

    expect(spawnSpy).toHaveBeenCalledTimes(1);
  });

  it("should say why it skipped a run", () => {
    const runner = createPipelineRunner(alerts);
    runner.start();
    runner.start();

    expect(logger.warnSpy).toHaveBeenCalledWith("previous run still going, skipping this one");
  });

  it("should start again once the previous run has finished", () => {
    const first = child();
    spawnSpy.mockReturnValue(first);
    const runner = createPipelineRunner(alerts);
    runner.start();

    first.exitCode = 0;
    runner.start();

    expect(spawnSpy).toHaveBeenCalledTimes(2);
  });

  it("should note a clean finish", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(0, null);

    expect(logger.infoSpy).toHaveBeenCalledWith("finished");
  });

  it("should say nothing to the user about a clean finish", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(0, null);

    expect(alerts.alert).not.toHaveBeenCalled();
  });

  it("should log a run that exited badly", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(1, null);

    expect(logger.errorSpy).toHaveBeenCalledWith("exited with 1");
  });

  it("should tell the user a search stopped early", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(1, null);

    expect(alerts.alert).toHaveBeenCalledWith(
      "pipeline-run",
      expect.stringContaining("The job search stopped early (exit code 1)")
    );
  });

  it("should name the signal when a run was killed rather than exited", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(null, "SIGKILL");

    expect(alerts.alert).toHaveBeenCalledWith(
      "pipeline-run",
      expect.stringContaining("The job search stopped early (SIGKILL)")
    );
  });

  it("should say when the next attempt is", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(1, null);

    expect(alerts.alert).toHaveBeenCalledWith(
      "pipeline-run",
      expect.stringContaining("It will try again in two hours")
    );
  });

  it("should tell the user a search that finished with a stage down, not that it stopped", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(2, null);

    expect(alerts.alert).toHaveBeenCalledWith(
      "pipeline-run",
      expect.stringContaining("The job search finished, but a part of it failed")
    );
  });

  it("should not call that a stop, since the pass did produce what it could", () => {
    createPipelineRunner(alerts).start();
    handlers.get("exit")?.(2, null);

    expect(alerts.alert).toHaveBeenCalledWith(
      "pipeline-run",
      expect.not.stringContaining("stopped early")
    );
  });

  it("should log a run that could not be started at all", () => {
    createPipelineRunner(alerts).start();
    handlers.get("error")?.(new Error("ENOENT"));

    expect(logger.errorSpy).toHaveBeenCalledWith("could not start — ENOENT");
  });

  it("should tell the user a search could not start", () => {
    createPipelineRunner(alerts).start();
    handlers.get("error")?.(new Error("ENOENT"));

    expect(alerts.alert).toHaveBeenCalledWith(
      "pipeline-start",
      "The job search could not start:\nENOENT"
    );
  });
});
