import { once } from "node:events";
import { createInterface } from "node:readline/promises";
import { copy } from "#setup/copy.en.ts";


// This is a CLI wizard: everything here is the user interface, not application
// logging, which is why it writes to stdout directly instead of using the logger.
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
    // If input is closed (Ctrl+C, or no terminal at all) the question would
    // never settle, so treat "closed" as an empty answer and let the step fail
    // with its own explanation.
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
