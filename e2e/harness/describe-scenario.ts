import { afterAll, afterEach, beforeAll, beforeEach, describe } from "vitest";
import { createWorld, type World, type WorldPlan } from "./world.ts";

// A scenario names what is being played and the board it starts from. The world
// is rebuilt for each one — bot restarted, rows wiped, cards re-created, and the
// scratch home's `out/` and shim logs deleted — so a scenario can be read on its
// own and never inherits the last one's leftovers. The one thing that survives is
// the database *schema*, which the bot wrote once and no scenario changes.
//
// The case names double as the running commentary on the watch page, which is
// why they read as sentences rather than as labels.

const FAILED = "fail";

export const describeScenario = (
  name: string,
  plan: WorldPlan,
  cases: (world: World) => void
): void => {
  describe(name, () => {
    const world = createWorld();

    let firstFailure: string | null = null;

    beforeAll(async () => {
      await world.open(name, plan);
    });

    beforeEach((context) => {
      world.step(context.task.name);
    });

    afterEach((context) => {
      if (context.task.result?.state !== FAILED) {
        return;
      }

      firstFailure ??= context.task.result.errors?.[0]?.message ?? context.task.name;
      world.verdict("failed", firstFailure);
    });

    afterAll(async () => {
      world.verdict(firstFailure === null ? "passed" : "failed", firstFailure);
      await world.close();
    });

    cases(world);
  });
};
