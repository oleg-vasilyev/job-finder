import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { config } from "#shared/config/config-instance.ts";
import type { Effort } from "#shared/config/effort-states.ts";
import { asRecord, asWritten } from "#shared/parsing/parsed-values.ts";
import { cappedTo } from "#shared/text/capped-text.ts";


const CLAUDE_TIMEOUT_MS = 5 * 60 * 1000;

const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;

const MODEL_NAME = /^[a-z0-9][a-z0-9.-]*$/i;

const ERROR_CHARS_IN_MESSAGE = 500;

const CLEAN_EXIT = 0;

const NOTHING_SAID = "no output";

const detailOf = (result: SpawnSyncReturns<string>): string =>
  cappedTo(result.stderr?.trim() || result.stdout?.trim() || NOTHING_SAID, ERROR_CHARS_IN_MESSAGE);

interface ClaudeEnvelope {
  is_error: boolean;
  result: string;
}

const envelopeIn = (stdout: string): ClaudeEnvelope => {
  const record = asRecord(JSON.parse(stdout));

  return { is_error: record["is_error"] === true, result: asWritten(record["result"]) };
};

const effortFlag = (effort: Effort | null): string => (effort === null ? "" : ` --effort ${effort}`);

export function askClaude(
  prompt: string,
  model = config.llm.scoringModel,
  effort = config.llm.scoringEffort
): string {
  if (!MODEL_NAME.test(model)) {
    throw new Error(`suspicious model name in settings.yaml: ${model}`);
  }

  const result = spawnSync(`claude -p --model ${model}${effortFlag(effort)} --output-format json`, {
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

  const envelope = envelopeIn(result.stdout);
  if (envelope.is_error) {
    throw new Error(`claude -p error: ${cappedTo(envelope.result, ERROR_CHARS_IN_MESSAGE)}`);
  }

  return envelope.result;
}
