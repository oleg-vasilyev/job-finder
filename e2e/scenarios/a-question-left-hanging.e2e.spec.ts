import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// The bot asks exactly one question — "why are you cancelling this?" — and it has
// no way to insist. The operator can answer something else, answer nothing, or
// answer it twice, and the chat has to stay coherent through all three.
//
// The rule the bot applies is in `bot/domain/text-route.ts`: a message starting
// with "/" is a command, anything else is the reason. This scenario is where that
// rule is worth watching, because it is the only place a plain sentence means
// something other than nothing.

const READY_TO_APPLY = {
  jobs: [
    {
      title: "Senior React Engineer",
      company: "Acme GmbH",
      score: 88,
      column: "Ready to approve",
    },
  ],
};

describeScenario("a question the operator answers with something else", READY_TO_APPLY, (world) => {
  const card = (): string => world.seeded()[0]!.cardId;
  const job = (): number => world.seeded()[0]!.jobId;

  it("should have offered the approval card unprompted, the card being in the column", () => {
    expect(world.captionsOn("✅ Applied")).toContain("🚫 Cancel");
  });

  it("should ask for a reason when the operator cancels", async () => {
    await world.tap("🚫 Cancel");

    expect(world.lastText()).toContain("Why are you cancelling");
  });

  it("should treat a command sent instead of a reason as the command", async () => {
    await world.say("/review");

    expect(world.lastText()).toContain("Review");
  });

  it("should not have taken the command as the reason", () => {
    expect(world.commentsOn(card()).join()).not.toContain("/review");
    expect(world.stored(job()).status).not.toBe("skipped");
  });

  it("should still be waiting, so the next plain message is the answer", async () => {
    await world.say("too far from my city");

    expect(world.lastText()).toContain("Cancelled");
  });

  it("should put the reason on the card where it will be looked for", () => {
    expect(world.commentsOn(card()).join()).toContain("too far from my city");
  });

  it("should archive the card and mark the job skipped", () => {
    expect(world.columnOf(card())).toBe("Rejected / Archived");
    expect(world.stored(job()).status).toBe("skipped");
  });

  it("should stop listening for a reason once it has one", async () => {
    const before = world.texts().length;

    await world.say("and the pay was low");

    expect(world.texts()).toHaveLength(before + 1);
  });

  it("should not have written that second message onto the card", () => {
    expect(world.commentsOn(card()).join()).not.toContain("the pay was low");
  });
});
