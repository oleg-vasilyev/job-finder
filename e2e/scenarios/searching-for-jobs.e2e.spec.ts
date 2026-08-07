import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// Nothing is seeded. Everything in this scenario is found by the bot itself:
// `src/run.ts` reads four job boards, drops what the title filter rejects, drops
// what it already has, fills in the description LinkedIn's card list leaves out,
// asks Claude to score the survivors, puts the good ones on the board, builds a
// package for the best, and reports the lot in one message.
//
// The postings are in `fake-boards/board-postings.ts`, one per fate. Read that
// file first — this one is only the assertions.

const nothingYet = { jobs: [] };

describeScenario("a search that finds jobs", nothingYet, (world) => {
  const titled = (title: string): { status: string; score: number | null } | undefined =>
    world.jobs().find((job) => job.title === title);

  it("should start with nothing found and nothing on the board", () => {
    expect(world.jobs()).toEqual([]);
    expect(world.cardsIn("Inbox")).toEqual([]);
  });

  it("should finish a whole search without a single stage failing", async () => {
    const run = await world.searchForJobs();

    expect(run.status).toBe(0);
  });

  const read = (prefix: string): readonly string[] =>
    world.boardReads().filter((each) => each.startsWith(prefix));

  it("should have read every board it was configured for", () => {
    expect(read("remotive/remote-jobs")).not.toEqual([]);
    expect(read("remoteok")).not.toEqual([]);
    expect(read("linkedin/jobs-guest")).not.toEqual([]);
    expect(read("greenhouse/acme-labs/jobs")).not.toEqual([]);
  });

  it("should run the three searches the profile derives, one page each", () => {
    expect(read("linkedin/jobs-guest")).toHaveLength(3);
  });

  it("should search the profile's own city, and the world for the same stack remotely", () => {
    const asked = read("linkedin/jobs-guest").map((each) => decodeURIComponent(each));

    expect(asked.filter((each) => each.includes("location=Berlin"))).toHaveLength(2);
    expect(asked.filter((each) => each.includes("location=Worldwide"))).toHaveLength(1);
  });

  it("should carry the profile's own stack into the search, not a built-in default", () => {
    expect(read("linkedin/jobs-guest").join()).toContain("keywords=React");
  });

  it("should never have stored the same job twice, however many boards carry it", () => {
    const listed = world.jobs().filter((job) => job.title === "Senior React Engineer");

    expect(listed).toHaveLength(1);
  });

  it("should keep the one it stored under the source that found it first", () => {
    expect(titled("Senior React Engineer")?.status).not.toBeUndefined();
    expect(world.jobs().find((job) => job.title === "Senior React Engineer")?.source).toBe(
      "remotive"
    );
  });

  it("should never store a title the filter rejects, so it is never scored either", () => {
    expect(titled("Junior Frontend Developer")).toBeUndefined();
  });

  it("should store exactly the five postings that survived both", () => {
    expect(world.jobs().map((job) => job.title).sort()).toEqual([
      "Frontend Engineer",
      "Frontend Engineer (Angular)",
      "Frontend Tech Lead",
      "Senior React Engineer",
      "Web Developer",
    ]);
  });

  it("should fill in the description a LinkedIn card does not carry", () => {
    expect(world.jobs().find((job) => job.title === "Frontend Tech Lead")?.description).toContain(
      "lead a frontend team"
    );
  });

  it("should archive the job with a dealbreaker instead of putting it on the board", () => {
    expect(titled("Frontend Engineer (Angular)")?.status).toBe("archived");
    expect(world.cardsIn("Inbox").join()).not.toContain("Angular");
    expect(world.cardsIn("Review").join()).not.toContain("Angular");
  });

  it("should leave what is only worth a look in Review, with its score on the card", () => {
    expect([...world.cardsIn("Review")].sort()).toEqual([
      "[65] Frontend Engineer — acme-labs",
      "[65] Web Developer — Initech",
    ]);
  });

  it("should put nothing in Review that it scored well enough to prepare", () => {
    expect(world.cardsIn("Review").join()).not.toContain("82");
  });

  it("should carry the score it was given onto the card", () => {
    expect(titled("Senior React Engineer")?.score).toBe(82);
    expect(titled("Web Developer")?.score).toBe(65);
  });

  it("should build a package only for what cleared the preparing threshold", () => {
    expect(world.packageFolders()).toHaveLength(2);
  });

  it("should move what it packaged into Ready to approve", () => {
    expect(world.cardsIn("Ready to approve").join()).toContain("Senior React Engineer");
    expect(world.cardsIn("Ready to approve").join()).toContain("Frontend Tech Lead");
  });

  it("should ask Claude once for the scores and once per package", () => {
    const asked = (what: string): number =>
      world.claudePrompts().filter((prompt) => prompt.includes(what)).length;

    expect(asked("scoring engine")).toBe(1);
    expect(asked("job-application package")).toBe(2);
  });

  it("should report the run in one message, naming what reached the board", () => {
    expect(world.lastText()).toContain("Senior React Engineer");
    expect(world.lastText()).toContain("82");
  });

  it("should keep out of that message what it archived", () => {
    expect(world.lastText()).not.toContain("Angular");
  });
});
