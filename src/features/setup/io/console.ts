import { once } from "node:events";
import { createInterface } from "node:readline/promises";
import { copy } from "#setup/copy.en.ts";


export function say(line = ""): void {
  process.stdout.write(`${line}\n`);
}

export function sayAll(lines: readonly string[]): void {
  for (const line of lines) {
    say(line);
  }
}

export async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await Promise.race([
      rl.question(copy.askSuffix(question)),
      once(rl, "close").then(() => ""),
    ]);

    return answer.trim();
  } finally {
    rl.close();
  }
}

export async function confirm(question: string): Promise<boolean> {
  return /^y(es)?$/i.test(await ask(copy.confirmSuffix(question)));
}
