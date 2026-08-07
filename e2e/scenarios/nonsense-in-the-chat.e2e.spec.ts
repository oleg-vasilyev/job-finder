import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// The operator typing things the bot was never designed for. None of it may
// produce a stack trace, a silent death or a message the bot cannot send — and
// the ones the bot deliberately ignores have to be ignored *on purpose*, which is
// why every case here checks the bot is still answering afterwards.

// The second job is named the way a real posting sometimes is: angle brackets and
// an ampersand, straight out of somebody's ATS. The bot sends plain text — no
// `parse_mode` anywhere in `telegram-client.ts` — so the right answer is that it
// arrives exactly as it was stored. Nothing is escaped and nothing is swallowed.
const A_JOB_ALREADY_TRACKED = {
  jobs: [
    {
      title: "Senior React Engineer",
      company: "Acme GmbH",
      url: "https://boards.example/acme-1",
      score: 88,
      column: "Review",
    },
    {
      title: "Frontend Engineer <b>Remote</b>",
      company: "Smith & Sons",
      url: "https://boards.example/smith-2",
      score: 71,
      column: "Review",
    },
  ],
};

describeScenario("a chat full of things the bot did not ask for", A_JOB_ALREADY_TRACKED, (world) => {
  const answersTo = async (text: string): Promise<string> => {
    const before = world.texts().length;
    await world.say(text);

    return world.texts().length > before + 1 ? world.lastText() : "";
  };

  it("should say what /add wants when it is sent with nothing after it", async () => {
    expect(await answersTo("/add")).toContain("link to the job posting");
  });

  it("should say the same for /add followed by something that is not a link", async () => {
    expect(await answersTo("/add my dream job")).toContain("link to the job posting");
  });

  it("should not have treated either of those as a failure", () => {
    expect(world.texts().join("\n")).not.toContain("Failed:");
  });

  it("should stay quiet for a command it never registered", async () => {
    expect(await answersTo("/teleport")).toBe("");
  });

  it("should stay quiet for a sentence that asks it nothing", async () => {
    expect(await answersTo("morning! anything good today?")).toBe("");
  });

  it("should stay quiet for a message that is only an emoji", async () => {
    expect(await answersTo("🙂")).toBe("");
  });

  it("should survive a message far longer than anything it sends", async () => {
    expect(await answersTo("job ".repeat(2000))).toBe("");
  });

  it("should still be listening after all of that", async () => {
    await world.say("/help");

    expect(world.lastText()).toContain("/review");
  });

  it("should recognise a job it already has rather than fetch it twice", async () => {
    await world.say("https://boards.example/acme-1");

    expect(world.lastText()).toContain("Senior React Engineer");
    expect(world.lastText()).toContain("Already in the pipeline");
  });

  it("should not have gone out to the web for a job it already had", () => {
    expect(world.boardReads()).toEqual([]);
  });

  it("should say it failed, and why, when the link leads nowhere", async () => {
    await world.say(`${world.origin}/boards/no-such-posting`);

    expect(world.lastText()).toContain("Failed");
  });

  it("should still be listening after a link that failed", async () => {
    await world.say("/help");

    expect(world.lastText()).toContain("/review");
  });

  it("should show a title carrying markup exactly as the posting wrote it", async () => {
    await world.say("/review");

    expect(world.texts().join("\n")).toContain("Frontend Engineer <b>Remote</b>");
    expect(world.texts().join("\n")).toContain("Smith & Sons");
  });

  it("should have sent that card rather than have it refused", () => {
    expect(world.captionsOn("✅ Approve")).toContain("🚫 Decline");
  });

  it("should have asked Telegram to interpret none of it, which is why it arrives whole", () => {
    expect([...new Set(world.parseModes())]).toEqual([""]);
  });
});
