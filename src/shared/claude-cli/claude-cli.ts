import { spawnSync } from "node:child_process";
import { config } from "#shared/config/config-instance.ts";


// The claude CLI can take a while on big prompts; cap it at 5 minutes.
const CLAUDE_TIMEOUT_MS = 5 * 60 * 1000;

// Allow a large JSON reply (scoring batches / full CVs) without truncation.
const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;

// Everything a model name may contain: "sonnet", "haiku", "claude-opus-4-8".
const MODEL_NAME = /^[a-z0-9][a-z0-9.-]*$/i;

// How much of an error to include in a thrown message.
const ERROR_TRUNC = 500;

const CLEAN_EXIT = 0;

interface ClaudeEnvelope {
  is_error?: boolean;
  result?: string;
}

export function askClaude(prompt: string, model = config.llm.scoringModel): string {
  // The CLI is `claude.cmd` on Windows, which Node refuses to spawn without a
  // shell — and passing an args array together with `shell: true` is deprecated
  // (the args would be concatenated unescaped). So the command is one string,
  // and the only interpolated value is checked against the shape of a model
  // name first, since it comes from settings.yaml.
  if (!MODEL_NAME.test(model)) {
    throw new Error(`suspicious model name in settings.yaml: ${model}`);
  }

  const result = spawnSync(`claude -p --model ${model} --output-format json`, {
    input: prompt,
    encoding: "utf8",
    shell: true,
    timeout: CLAUDE_TIMEOUT_MS,
    maxBuffer: MAX_OUTPUT_BYTES,
  });
  if (result.error) {
    throw result.error;
  }

  if (result.status !== CLEAN_EXIT) {
    throw new Error(
      `claude -p exited with ${String(result.status)}: ${result.stderr?.slice(0, ERROR_TRUNC)}`
    );
  }

  const envelope = JSON.parse(result.stdout) as ClaudeEnvelope;
  if (envelope.is_error) {
    throw new Error(`claude -p error: ${envelope.result?.slice(0, ERROR_TRUNC)}`);
  }

  return envelope.result ?? "";
}
