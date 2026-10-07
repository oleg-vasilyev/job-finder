import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Config } from "#shared/config/derive-config.ts";


interface SpawnResult {
  error?: Error;
  status?: number | null;
  stdout?: string;
  stderr?: string;
}

const spawnSyncSpy = vi.fn<(command: string, options: Record<string, unknown>) => SpawnResult>();

vi.mock("node:child_process", () => ({
  spawnSync: (command: string, options: Record<string, unknown>) =>
    spawnSyncSpy(command, options),
}));

const llm = {
  scoringModel: "sonnet",
  scoringEffort: "low",
  packageModel: "opus",
  packageEffort: "max",
  scoreBatchSize: 8,
} satisfies Config["llm"];

vi.mock("#shared/config/config-instance.ts", () => ({ config: { llm } }));

const { askClaude } = await import("#shared/claude-cli/claude-cli.ts");

const replied = (result: string): SpawnResult => ({
  status: 0,
  stdout: JSON.stringify({ result }),
});

const commandRun = (): string => spawnSyncSpy.mock.calls[0]?.[0] ?? "";

const optionsUsed = (): Record<string, unknown> => spawnSyncSpy.mock.calls[0]?.[1] ?? {};

const messageThrownBy = (run: () => unknown): string => {
  try {
    run();
  } catch (failure) {
    return (failure as Error).message;
  }

  return "";
};

describe("askClaude()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    spawnSyncSpy.mockReturnValue(replied("hello"));
  });

  it("should return what the CLI put in the result field", () => {
    expect(askClaude("prompt")).toBe("hello");
  });

  it("should ask for JSON output, since the envelope is what it reads", () => {
    askClaude("prompt");

    expect(commandRun()).toContain("--output-format json");
  });

  it("should use the scoring model from settings when none is named", () => {
    askClaude("prompt");

    expect(commandRun()).toContain("--model sonnet");
  });

  it("should use the scoring effort from settings when none is named", () => {
    askClaude("prompt");

    expect(commandRun()).toBe("claude -p --model sonnet --effort low --output-format json");
  });

  it("should use the effort it was handed", () => {
    askClaude("prompt", "opus", "max");

    expect(commandRun()).toBe("claude -p --model opus --effort max --output-format json");
  });

  it("should pass no effort flag when the effort is unset", () => {
    askClaude("prompt", "opus", null);

    expect(commandRun()).toBe("claude -p --model opus --output-format json");
  });

  it("should use the model it was handed", () => {
    askClaude("prompt", "haiku");

    expect(commandRun()).toContain("--model haiku");
  });

  it("should pass the prompt on stdin rather than on the command line", () => {
    askClaude("a very long prompt");

    expect(optionsUsed()["input"]).toBe("a very long prompt");
    expect(commandRun()).not.toContain("a very long prompt");
  });

  it("should run through a shell, because the CLI is a .cmd on Windows", () => {
    askClaude("prompt");

    expect(optionsUsed()["shell"]).toBe(true);
  });

  it("should refuse a model name that could carry a shell command", () => {
    expect(() => askClaude("prompt", "sonnet; rm -rf /")).toThrow("suspicious model name");
  });

  it("should refuse a model name starting with a dash, which would read as a flag", () => {
    expect(() => askClaude("prompt", "-p")).toThrow("suspicious model name");
  });

  it("should refuse an empty model name", () => {
    expect(() => askClaude("prompt", "")).toThrow("suspicious model name");
  });

  it("should accept a full model id with dots and dashes", () => {
    expect(() => askClaude("prompt", "claude-opus-4.8")).not.toThrow();
  });

  it("should not run anything when the model name is refused", () => {
    expect(() => askClaude("prompt", "bad name")).toThrow();
    expect(spawnSyncSpy).not.toHaveBeenCalled();
  });

  it("should read the CLI's output as text, not as bytes", () => {
    askClaude("prompt");

    expect(optionsUsed()["encoding"]).toBe("utf8");
  });

  it("should cap the run at five minutes, so a hung CLI cannot stall the pass", () => {
    askClaude("prompt");

    expect(optionsUsed()["timeout"]).toBe(300000);
  });

  it("should allow a reply far larger than the default buffer, since a CV is one", () => {
    askClaude("prompt");

    expect(optionsUsed()["maxBuffer"]).toBe(33554432);
  });

  it("should rethrow the failure when the CLI could not be started at all", () => {
    spawnSyncSpy.mockReturnValue({ error: new Error("ENOENT") });

    expect(() => askClaude("prompt")).toThrow("ENOENT");
  });

  it("should refuse a non-zero exit and say what the code was", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "not logged in" });

    expect(() => askClaude("prompt")).toThrow("exited with 1");
  });

  it("should include the CLI's own complaint in that failure", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "not logged in" });

    expect(() => askClaude("prompt")).toThrow("not logged in");
  });

  it("should refuse an envelope the CLI marked as an error", () => {
    spawnSyncSpy.mockReturnValue({
      status: 0,
      stdout: JSON.stringify({ is_error: true, result: "rate limited" }),
    });

    expect(() => askClaude("prompt")).toThrow("rate limited");
  });

  it("should return an empty reply rather than undefined when the envelope has none", () => {
    spawnSyncSpy.mockReturnValue({ status: 0, stdout: "{}" });

    expect(askClaude("prompt")).toBe("");
  });

  it("should return an empty reply when the CLI printed a bare null", () => {
    spawnSyncSpy.mockReturnValue({ status: 0, stdout: "null" });

    expect(askClaude("prompt")).toBe("");
  });

  it("should return an empty reply when the CLI printed an array instead of an envelope", () => {
    spawnSyncSpy.mockReturnValue({ status: 0, stdout: "[]" });

    expect(askClaude("prompt")).toBe("");
  });

  it("should read a result that is not a string rather than hand a number on", () => {
    spawnSyncSpy.mockReturnValue({ status: 0, stdout: JSON.stringify({ result: 80 }) });

    expect(askClaude("prompt")).toBe("80");
  });

  it("should treat an is_error that is not a boolean as no error", () => {
    spawnSyncSpy.mockReturnValue({
      status: 0,
      stdout: JSON.stringify({ is_error: "no", result: "fine" }),
    });

    expect(askClaude("prompt")).toBe("fine");
  });

  it("should cut a huge stderr, so one failure cannot fill the log", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "e".repeat(2000) });

    expect(messageThrownBy(() => askClaude("prompt"))).not.toMatch(/e{501}/);
  });

  it("should keep the first part of that stderr rather than drop it", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "e".repeat(2000) });

    expect(messageThrownBy(() => askClaude("prompt"))).toMatch(/e{500}/);
  });

  it("should survive a failure that produced no stderr at all", () => {
    spawnSyncSpy.mockReturnValue({ status: 1 });

    expect(() => askClaude("prompt")).toThrow("exited with 1");
  });

  it("should fall back to stdout, which is where --output-format json puts the reason", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stdout: '{"error":"usage limit reached"}' });

    expect(() => askClaude("prompt")).toThrow("usage limit reached");
  });

  it("should prefer stderr over stdout when the CLI wrote both", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "not logged in", stdout: "some progress" });

    expect(messageThrownBy(() => askClaude("prompt"))).toContain("not logged in");
  });

  it("should say so outright when the failure came with nothing at all", () => {
    spawnSyncSpy.mockReturnValue({ status: 1 });

    expect(messageThrownBy(() => askClaude("prompt"))).toContain("no output");
  });

  it("should treat whitespace-only stderr as nothing, not as a reason", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "  \n ", stdout: "the real reason" });

    expect(messageThrownBy(() => askClaude("prompt"))).toContain("the real reason");
  });

  it("should treat whitespace-only stdout as nothing either", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stdout: "  \n " });

    expect(messageThrownBy(() => askClaude("prompt"))).toContain("no output");
  });

  it("should cut a huge stdout fallback the same way as stderr", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stdout: "y".repeat(2000) });

    expect(messageThrownBy(() => askClaude("prompt"))).not.toMatch(/y{501}/);
  });

  it("should cut a huge error result the same way", () => {
    spawnSyncSpy.mockReturnValue({
      status: 0,
      stdout: JSON.stringify({ is_error: true, result: "x".repeat(2000) }),
    });

    expect(messageThrownBy(() => askClaude("prompt"))).not.toMatch(/x{501}/);
  });

  it("should keep the first part of that error result", () => {
    spawnSyncSpy.mockReturnValue({
      status: 0,
      stdout: JSON.stringify({ is_error: true, result: "x".repeat(2000) }),
    });

    expect(messageThrownBy(() => askClaude("prompt"))).toMatch(/x{500}/);
  });

  it("should survive an error envelope carrying no message", () => {
    spawnSyncSpy.mockReturnValue({ status: 0, stdout: JSON.stringify({ is_error: true }) });

    expect(() => askClaude("prompt")).toThrow("claude -p error");
  });
});
