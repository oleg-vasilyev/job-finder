import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { Effort } from "#shared/config/effort-states.ts";


const REFUSAL_EXIT_CODE = 3;

const OVER_THE_DEFAULT_OUTPUT_BUFFER = 2 * 1024 * 1024;

const LONGER_THAN_A_COMMAND_LINE = 64 * 1024;

const EXECUTABLE = 0o755;

const ON_WINDOWS = process.platform === "win32";

const SHIM = `
const chunks = [];
for await (const chunk of process.stdin) {
  chunks.push(chunk);
}

const input = Buffer.concat(chunks).toString("utf8");
const mode = process.env.CLAUDE_SHIM_MODE ?? "echo";

if (mode === "refuse") {
  process.stderr.write("the shim refused the prompt");
  process.exit(${String(REFUSAL_EXIT_CODE)});
}

if (mode === "error") {
  process.stdout.write(JSON.stringify({ is_error: true, result: "the model is overloaded" }));
  process.exit(0);
}

if (mode === "big") {
  process.stdout.write(
    JSON.stringify({ is_error: false, result: "x".repeat(${String(OVER_THE_DEFAULT_OUTPUT_BUFFER)}) })
  );
  process.exit(0);
}

process.stdout.write(
  JSON.stringify({
    is_error: false,
    result: JSON.stringify({ argv: process.argv.slice(2), input }),
  })
);
`;

const WINDOWS_LAUNCHER = '@echo off\r\nnode "%~dp0claude-shim.mjs" %*\r\n';

const POSIX_LAUNCHER = '#!/bin/sh\nexec node "$(dirname "$0")/claude-shim.mjs" "$@"\n';

let shimDir = "";
let realPath = "";

interface ShimReply {
  argv: string[];
  input: string;
}

const replyTo = (prompt: string, model = "haiku", effort: Effort | null = null): ShimReply =>
  JSON.parse(askClaude(prompt, model, effort)) as ShimReply;

beforeAll(() => {
  shimDir = mkdtempSync(join(tmpdir(), "job-finder-claude-shim-"));
  writeFileSync(join(shimDir, "claude-shim.mjs"), SHIM, "utf8");

  const launcher = join(shimDir, ON_WINDOWS ? "claude.cmd" : "claude");
  writeFileSync(launcher, ON_WINDOWS ? WINDOWS_LAUNCHER : POSIX_LAUNCHER, "utf8");
  if (!ON_WINDOWS) {
    chmodSync(launcher, EXECUTABLE);
  }

  realPath = process.env["PATH"] ?? "";
  process.env["PATH"] = `${shimDir}${delimiter}${realPath}`;
});

afterEach(() => {
  delete process.env["CLAUDE_SHIM_MODE"];
});

afterAll(() => {
  process.env["PATH"] = realPath;
  rmSync(shimDir, { recursive: true, force: true });
});

describe("askClaude() against a real process", () => {
  it("should return what the CLI printed in the result field", () => {
    expect(replyTo("hello").input).toBe("hello");
  });

  it("should hand the prompt over as UTF-8, whatever the console codepage is", () => {
    const prompt = "Оцени вакансию — Frontend Lead 🎯 «удалёнка»";

    expect(replyTo(prompt).input).toBe(prompt);
  });

  it("should hand over a prompt too long for a command line, since it goes on stdin", () => {
    const prompt = "a".repeat(LONGER_THAN_A_COMMAND_LINE);

    expect(replyTo(prompt).input).toHaveLength(LONGER_THAN_A_COMMAND_LINE);
  });

  it("should ask the CLI for one JSON answer and no session", () => {
    expect(replyTo("hello").argv).toEqual(["-p", "--model", "haiku", "--output-format", "json"]);
  });

  it("should hand the CLI the effort as a flag and its level as the next argument", () => {
    expect(replyTo("hello", "haiku", Effort.ExtraHigh).argv).toEqual([
      "-p",
      "--model",
      "haiku",
      "--effort",
      "xhigh",
      "--output-format",
      "json",
    ]);
  });

  it("should get a dotted model name through the shell unsplit", () => {
    expect(replyTo("hello", "claude-opus-4.5").argv).toContain("claude-opus-4.5");
  });

  it("should accept a reply far larger than the default output buffer", () => {
    process.env["CLAUDE_SHIM_MODE"] = "big";

    expect(askClaude("hello", "haiku")).toHaveLength(OVER_THE_DEFAULT_OUTPUT_BUFFER);
  });

  it("should raise what the CLI printed when it exits non-zero", () => {
    process.env["CLAUDE_SHIM_MODE"] = "refuse";

    expect(() => askClaude("hello", "haiku")).toThrow(
      `claude -p exited with ${String(REFUSAL_EXIT_CODE)}: the shim refused the prompt`
    );
  });

  it("should raise the failure the envelope reports even on a clean exit", () => {
    process.env["CLAUDE_SHIM_MODE"] = "error";

    expect(() => askClaude("hello", "haiku")).toThrow("claude -p error: the model is overloaded");
  });

  it("should refuse a model name the shell could read as a second command", () => {
    expect(() => askClaude("hello", "haiku && del data")).toThrow(
      "suspicious model name in settings.yaml"
    );
  });
});
