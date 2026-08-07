import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// A button in Telegram outlives what it points at. The operator scrolls back and
// taps a card from last week, or taps Approve twice because the first tap seemed
// slow. None of that is misuse — it is what a chat client is — and none of it may
// throw.
//
// The second half goes further than the product can: `world.forget()` DELETES the
// row, which nothing in the bot does — PLAN.md's rule is that a job is archived,
// never deleted. It is here because the guard in `dispatch.ts` exists for exactly
// this shape, and only database surgery or a bug can produce it.

const ONE_WAITING = {
  jobs: [
    {
      title: "Senior React Engineer",
      company: "Acme GmbH",
      score: 88,
      summary: "React and TypeScript.",
      column: "Review",
      packaged: false,
    },
  ],
};

describeScenario("a tap that came too late", ONE_WAITING, (world) => {
  const job = (): number => world.seeded()[0]!.jobId;

  it("should take the first tap normally", async () => {
    await world.say("/review");
    await world.tap("✅ Approve");

    expect(world.lastAnswer()).not.toBe("");
    expect(world.columnOf(world.seeded()[0]!.cardId)).toBe("Ready to approve");
  });

  it("should answer the same tap arriving a second time, not let it fall silent", async () => {
    const before = world.answers().length;

    await world.tapAgain();

    expect(world.answers()).toHaveLength(before + 1);
  });

  it("should not tell the operator that anything went wrong", () => {
    expect(world.texts().join("\n")).not.toContain("Error:");
    expect(world.texts().join("\n")).not.toContain("Failed:");
    expect(world.texts().join("\n")).not.toContain("Couldn't prepare");
  });

  it("should not build the package a second time, which is what the tap would cost", () => {
    expect(world.packageFolders()).toHaveLength(1);
    expect(world.claudePrompts()).toHaveLength(1);
  });

  it("should leave the card where the first tap put it", () => {
    expect(world.columnOf(world.seeded()[0]!.cardId)).toBe("Ready to approve");
  });

  let saidBeforeTheRowWentAway = 0;

  it("should say it cannot find a job whose row is gone, rather than crash", async () => {
    saidBeforeTheRowWentAway = world.texts().length;
    world.forget(job());

    await world.tapAgain();

    expect(world.lastAnswer()).toBe("Job not found");
  });

  it("should have answered that tap in the button alone, writing nothing to the chat", () => {
    expect(world.texts()).toHaveLength(saidBeforeTheRowWentAway);
  });

  it("should still be listening after a tap that pointed at nothing", async () => {
    await world.say("/help");

    expect(world.lastText()).toContain("/review");
  });

  it("should call the queue empty, the approved card having left Review long ago", async () => {
    await world.say("/review");

    expect(world.lastText()).toBe('"Review" is empty.');
  });
});
