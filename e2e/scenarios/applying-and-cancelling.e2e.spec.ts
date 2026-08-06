import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// Both scenarios start from a card sitting in "Ready to approve" with nobody
// told about it yet — which is what dragging a card there by hand looks like to
// the bot. The board check runs on the listener's first tick, so the approval
// card is already in the chat before the first case.

const draggedCard = {
  jobs: [
    {
      title: "Frontend Tech Lead",
      company: "Initech",
      score: 91,
      column: "Ready to approve",
    },
  ],
};

describeScenario("a card dragged into Ready to approve is applied for", draggedCard, (world) => {
  it("should notice the card without being asked", () => {
    expect(world.texts().join("\n")).toContain("Ready to approve");
  });

  it("should name the job it noticed, not just the column", () => {
    expect(world.texts().join("\n")).toContain("Frontend Tech Lead");
  });

  it("should offer the two things left to do about an application", () => {
    expect(world.captionsOn("✅ Applied")).toEqual([
      "🔗 Job",
      "📋 Trello card",
      "✅ Applied",
      "🚫 Cancel",
    ]);
  });

  it("should confirm the tap in the words the operator pressed", async () => {
    await world.tap("✅ Applied");

    expect(world.lastAnswer()).toBe("Marked as applied");
  });

  it("should move the card into Applied", () => {
    expect(world.columnOf(world.seeded()[0]!.cardId)).toBe("Applied");
  });

  it("should stamp the day it was applied for, which the digest counts", () => {
    expect(world.stored(world.seeded()[0]!.jobId).applied_at).not.toBeNull();
  });

  it("should not tell the operator about the same card twice", async () => {
    const beforeCount = world.texts().length;

    await world.settle();

    expect(world.texts()).toHaveLength(beforeCount);
  });
});

describeScenario("an approval is cancelled with a reason", draggedCard, (world) => {
  it("should ask for the reason rather than cancel on the tap alone", async () => {
    await world.tap("🚫 Cancel");

    expect(world.lastAnswer()).toBe("Send the reason");
    expect(world.lastText()).toContain("Why are you cancelling");
  });

  it("should leave the card where it was until the reason arrives", () => {
    expect(world.columnOf(world.seeded()[0]!.cardId)).toBe("Ready to approve");
  });

  it("should take the next plain message as the reason", async () => {
    await world.say("Salary below the floor");

    expect(world.lastText()).toContain("Initech");
  });

  it("should write the reason onto the card, where it outlives the chat", () => {
    expect(world.commentsOn(world.seeded()[0]!.cardId)).toContain(
      "**Cancelled** — Salary below the floor"
    );
  });

  it("should archive the card and mark the job skipped", () => {
    expect(world.columnOf(world.seeded()[0]!.cardId)).toBe("Rejected / Archived");
    expect(world.stored(world.seeded()[0]!.jobId).status).toBe("skipped");
  });

  it("should stop treating plain messages as reasons once one has been given", async () => {
    const beforeCount = world.texts().length;

    await world.say("just thinking out loud");

    expect(world.texts()).toHaveLength(beforeCount + 1);
  });
});
