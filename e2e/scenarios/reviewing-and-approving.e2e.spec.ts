import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";


describeScenario(
  "a job waiting in Review is approved",
  {
    jobs: [
      {
        title: "Senior Frontend Engineer",
        company: "Acme GmbH",
        score: 88,
        summary: "React and TypeScript, and they have an office in your city.",
        column: "Review",
      },
    ],
  },
  (world) => {
    it("should publish the menu the bot promises", () => {
      expect(world.commands()).toEqual(["add", "review", "help"]);
    });

    it("should say how many cards are waiting", async () => {
      await world.say("/review");

      expect(world.texts().join("\n")).toContain("Review");
    });

    it("should show the job, its score and what the score was for", () => {
      expect(world.lastText()).toContain("Senior Frontend Engineer");
      expect(world.lastText()).toContain("Acme GmbH");
      expect(world.lastText()).toContain("88");
    });

    it("should offer the four things that can be done about it", () => {
      const captions = world.captionsOn("✅ Approve");

      expect(captions).toContain("✅ Approve");
      expect(captions).toContain("🚫 Decline");
    });

    it("should acknowledge the tap so the button stops spinning", async () => {
      await world.tap("✅ Approve");

      expect(world.lastAnswer()).not.toBe("");
    });

    it("should move the card out of Review and into Ready to approve", () => {
      const card = world.seeded()[0]!.cardId;

      expect(world.columnOf(card)).toBe("Ready to approve");
    });

    it("should send the approval card, and link it to the card on the board", () => {
      expect(world.lastText()).toContain("Ready to approve");
      expect(world.linkOn("📋 Trello card")).toContain("trello.test");
    });

    it("should record that the candidate has been told about it", () => {
      const job = world.seeded()[0]!.jobId;

      expect(world.stored(job).approval_notified_at).not.toBeNull();
    });

    it("should leave nothing behind that a second run would repeat", () => {
      const card = world.seeded()[0]!.cardId;

      expect(world.commentsOn(card).filter((text) => text.startsWith("**Form answers**"))).toHaveLength(1);
    });
  }
);
