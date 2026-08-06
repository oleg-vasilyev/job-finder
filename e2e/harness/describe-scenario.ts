import { afterAll, beforeAll, describe } from "vitest";
import { createWorld, type World, type WorldPlan } from "./world.ts";

// A scenario names what is being played and the board it starts from. The world
// is rebuilt for each one — bot restarted, rows wiped, cards re-created — so a
// scenario can be read on its own and never inherits the last one's leftovers.

export const describeScenario = (
  name: string,
  plan: WorldPlan,
  cases: (world: World) => void
): void => {
  describe(name, () => {
    const world = createWorld();

    beforeAll(async () => {
      await world.open(plan);
    });

    afterAll(async () => {
      await world.close();
    });

    cases(world);
  });
};
