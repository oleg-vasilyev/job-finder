import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { config } from "#shared/config/config-instance.ts";


const CLAUDE_TIMEOUT_MS = 5 * 60 * 1000;

const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;

const MODEL_NAME = /^[a-z0-9][a-z0-9.-]*$/i;

const ERROR_CHARS_IN_MESSAGE = 500;

const CLEAN_EXIT = 0;

const NOTHING_SAID = "no output";

const detailOf = (result: SpawnSyncReturns<string>): string =>
  (result.stderr?.trim() || result.stdout?.trim() || NOTHING_SAID).slice(0, ERROR_CHARS_IN_MESSAGE);

interface ClaudeEnvelope {
  is_error?: boolean;
  result?: string;
}

export function askClaude(prompt: string, model = config.llm.scoringModel): string {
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
    throw new Error(`claude -p exited with ${String(result.status)}: ${detailOf(result)}`);
  }

  const envelope = JSON.parse(result.stdout) as ClaudeEnvelope;
  if (envelope.is_error) {
    throw new Error(`claude -p error: ${envelope.result?.slice(0, ERROR_CHARS_IN_MESSAGE)}`);
  }

  return envelope.result ?? "";
}
