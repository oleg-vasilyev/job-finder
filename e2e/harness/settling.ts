import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Every verb waits for QUIET_MS of silence from the fake and then believes the
// bot has finished. That belief holds only while the longest pause the bot takes
// *inside* one piece of work is shorter — `/review` sleeps between cards, so a
// longer throttle would make every scenario assert against a half-sent list.
//
// `e2e/` may not import from `src/`, and this does not: it reads the file as
// text, which is enough to turn a silent coupling into a loud one.

export const QUIET_MS = 600;

const FLOWS = ["src", "features", "bot", "io", "chat", "flows.ts"];

const THROTTLE = /REVIEW_THROTTLE_MS\s*=\s*(\d+)/;

const projectRoot = resolve(import.meta.dirname, "..", "..");

export const throttleFitsQuiet = (): void => {
  const source = readFileSync(resolve(projectRoot, ...FLOWS), "utf8");
  const found = THROTTLE.exec(source)?.[1];

  if (found === undefined) {
    throw new Error(
      `could not find REVIEW_THROTTLE_MS in ${FLOWS.join("/")} — ` +
        `if it moved, settling.ts has to follow it or the harness is guessing`
    );
  }

  if (Number(found) >= QUIET_MS) {
    throw new Error(
      `the review flow pauses ${found}ms between cards and a scenario only waits ` +
        `${String(QUIET_MS)}ms for quiet — every scenario would assert against a list ` +
        `the bot has not finished sending`
    );
  }
};
