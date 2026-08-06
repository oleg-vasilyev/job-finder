import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// Nothing seeded: the board is empty and the database has no jobs. What the bot
// does with nothing to work on is as much a behaviour as what it does with a
// queue, and it is the state a new install starts in.

const nothingAtAll = { jobs: [] };

describeScenario("the bot with nothing on the board", nothingAtAll, (world) => {
  it("should publish its menu even with nothing to show", () => {
    expect(world.commands()).toEqual(["add", "review", "help"]);
  });

  it("should say the column is empty rather than send an empty list", async () => {
    await world.say("/review");

    expect(world.lastText()).toBe('"Review" is empty.');
  });

  it("should offer nothing to tap when there is nothing to decide", () => {
    expect(world.messages().at(-1)?.buttons).toEqual([]);
  });

  it("should answer /help with the commands it actually registered", async () => {
    await world.say("/help");

    for (const command of world.commands()) {
      expect(world.lastText()).toContain(`/${command}`);
    }
  });

  it("should say what a tap on the approval card will do, before one exists", () => {
    expect(world.lastText()).toContain("✅ Applied");
    expect(world.lastText()).toContain("🚫 Cancel");
  });

  it("should take /start as a request for the same help", async () => {
    const help = world.lastText();

    await world.say("/start");

    expect(world.lastText()).toBe(help);
  });

  it("should stay quiet for a message that asks for nothing", async () => {
    const beforeCount = world.texts().length;

    await world.say("thanks!");

    expect(world.texts()).toHaveLength(beforeCount + 1);
  });

  it("should not have started a search of its own during all that", () => {
    expect(world.botOutput()).not.toContain("pipeline-run");
  });
});
