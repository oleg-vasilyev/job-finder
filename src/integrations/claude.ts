import { spawnSync } from "node:child_process";
import { config } from "../shared/config.ts";

export function askClaude(prompt: string, model = config.llm.scoringModel): string {
  const result = spawnSync(
    "claude",
    ["-p", "--model", model, "--output-format", "json"],
    {
      input: prompt,
      encoding: "utf8",
      shell: true,
      timeout: 300000,
      maxBuffer: 32 * 1024 * 1024,
    }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`claude -p exited with ${result.status}: ${result.stderr?.slice(0, 500)}`);
  }
  const envelope = JSON.parse(result.stdout);
  if (envelope.is_error) throw new Error(`claude -p error: ${envelope.result?.slice(0, 500)}`);
  return envelope.result as string;
}

export function parseJsonReply(reply: string): unknown {
  const cleaned = reply
    .replace(/^[\s\S]*?```(?:json)?\s*\n?/, (m) => (reply.includes("```") ? "" : m))
    .replace(/```[\s\S]*$/, "")
    .trim();
  const start = cleaned.search(/[[{]/);
  if (start === -1) throw new Error(`no JSON found in reply: ${reply.slice(0, 200)}`);
  return JSON.parse(cleaned.slice(start));
}
