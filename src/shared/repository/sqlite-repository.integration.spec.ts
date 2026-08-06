import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { RawJob } from "#shared/jobs/job-types.ts";


const DB_FILE = join(tmpdir(), `job-finder-sqlite-spec-${process.pid}.db`);

process.env["DB_PATH"] = DB_FILE;

const { sqliteJobsRepository, sqliteRunsRepository, sqliteBotStateRepository, sqliteMailRepository } =
  await import("#shared/repository/sqlite-repository.ts");
const { db } = await import("#shared/repository/connection.ts");

const jobs = sqliteJobsRepository;

const NONE = 0;

const ONE = 1;

const TWO = 2;

const HIGH_SCORE = 80;

const LOW_SCORE = 40;

const PACKAGE_FLOOR = 75;

const MANY = 10;

const rawJob = (fields: Partial<RawJob> = {}): RawJob => ({
  source: "remotive",
  title: "Frontend Engineer",
  company: "Acme",
  url: "https://example.com/jobs/1",
  ...fields,
});

const addJob = (fields: Partial<RawJob> = {}): number => {
  const job = rawJob(fields);
  jobs.insert(job);

  return jobs.latestIdByUrl(job.url)!;
};

beforeEach(() => {
  db.exec("DELETE FROM jobs");
  db.exec("DELETE FROM runs");
  db.exec("DELETE FROM bot_state");
  db.exec("DELETE FROM mail_processed");
});

afterAll(() => {
  db.close();
  for (const suffix of ["", "-wal", "-shm"]) {
    rmSync(`${DB_FILE}${suffix}`, { force: true });
  }
});

describe("storing a job", () => {
  it("should report that a new job was stored", () => {
    expect(jobs.insert(rawJob())).toBe(true);
  });

  it("should refuse the same job twice, which is what dedup means here", () => {
    jobs.insert(rawJob());

    expect(jobs.insert(rawJob({ url: "https://elsewhere.example/2" }))).toBe(false);
  });

  it("should store a different role at the same company", () => {
    jobs.insert(rawJob());

    expect(jobs.insert(rawJob({ title: "Backend Engineer", url: "https://example.com/2" }))).toBe(
      true
    );
  });

  it("should read back everything it was given", () => {
    const id = addJob({
      sourceId: "abc",
      location: "Tbilisi",
      description: "Build things",
      salary: "100k",
      tags: ["react"],
      postedAt: "2026-01-01",
    });

    expect(jobs.byId(id)).toMatchObject({
      source: "remotive",
      source_id: "abc",
      title: "Frontend Engineer",
      company: "Acme",
      location: "Tbilisi",
      description: "Build things",
      salary: "100k",
      tags: "react",
      posted_at: "2026-01-01",
    });
  });

  it("should start a stored job as new and unscored", () => {
    const id = addJob();

    expect(jobs.byId(id)).toMatchObject({ status: "new", score: null, trello_card_id: null });
  });

  it("should return nothing for an id that was never stored", () => {
    expect(jobs.byId(MANY)).toBeUndefined();
  });
});

describe("finding a job again", () => {
  it("should find one by its exact url", () => {
    const id = addJob();

    expect(jobs.findByUrl("https://example.com/jobs/1")?.id).toBe(id);
  });

  it("should find one whose stored url carries extra query parameters", () => {
    addJob({ url: "https://example.com/jobs/1?ref=feed" });

    expect(jobs.findByUrl("https://example.com/jobs/1")).toBeDefined();
  });

  it("should return nothing for a url it has never seen", () => {
    expect(jobs.findByUrl("https://nowhere.example/x")).toBeUndefined();
  });

  it("should read an underscore in a url as itself, not as any character", () => {
    addJob({ url: "https://example.com/jobs/jobX1" });

    expect(jobs.findByUrl("https://example.com/jobs/job_1")).toBeUndefined();
  });

  it("should read a percent in a url as itself, not as any text", () => {
    addJob({ url: "https://example.com/jobs/1" });

    expect(jobs.findByUrl("https://example.com/%")).toBeUndefined();
  });

  it("should return the newest id when a url was stored more than once", () => {
    const first = addJob();
    db.exec("UPDATE jobs SET fingerprint = 'other|role'");
    const second = addJob();

    expect(jobs.latestIdByUrl("https://example.com/jobs/1")).toBe(Math.max(first, second));
  });

  it("should recognise a LinkedIn job it already has by its source id", () => {
    addJob({ source: "linkedin-guest", sourceId: "4055" });

    expect(jobs.existsFromLinkedIn("4055")).toBe(true);
  });

  it("should recognise one by the job id inside its url", () => {
    addJob({ source: "linkedin-guest", url: "https://linkedin.com/jobs/view/4055/" });

    expect(jobs.existsFromLinkedIn("4055")).toBe(true);
  });

  it("should recognise one whose url ends at the job id", () => {
    addJob({ source: "linkedin-guest", url: "https://linkedin.com/jobs/view/4055" });

    expect(jobs.existsFromLinkedIn("4055")).toBe(true);
  });

  it("should recognise one whose url carries a query after the job id", () => {
    addJob({ source: "linkedin-guest", url: "https://linkedin.com/jobs/view/4055?ref=feed" });

    expect(jobs.existsFromLinkedIn("4055")).toBe(true);
  });

  it("should not mistake a longer job id that starts the same for one it has", () => {
    addJob({ source: "linkedin-guest", url: "https://linkedin.com/jobs/view/40551/" });

    expect(jobs.existsFromLinkedIn("4055")).toBe(false);
  });

  it("should not claim to have a LinkedIn job it has never seen", () => {
    expect(jobs.existsFromLinkedIn("9999")).toBe(false);
  });
});

describe("what the scorer picks up", () => {
  it("should offer every job still marked new", () => {
    addJob();

    expect(jobs.unscored()).toHaveLength(ONE);
  });

  it("should stop offering a job once it has been scored", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, "{}", "scored");

    expect(jobs.unscored()).toHaveLength(NONE);
  });

  it("should offer one job by id for a re-score", () => {
    const id = addJob();

    expect(jobs.scorableById(id)?.title).toBe("Frontend Engineer");
  });

  it("should return nothing when asked to re-score a job that is gone", () => {
    expect(jobs.scorableById(MANY)).toBeUndefined();
  });

  it("should store the score, the reasoning and the new status together", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, '{"summary":"good fit"}', "scored");

    expect(jobs.byId(id)).toMatchObject({
      score: HIGH_SCORE,
      score_json: '{"summary":"good fit"}',
      status: "scored",
    });
  });

  it("should hand the stored reasoning back on its own", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, '{"summary":"good fit"}', "scored");

    expect(jobs.scoreJson(id)).toBe('{"summary":"good fit"}');
  });

  it("should report no reasoning for a job that has not been scored", () => {
    expect(jobs.scoreJson(addJob())).toBeUndefined();
  });

  it("should report no reasoning for a job that does not exist", () => {
    expect(jobs.scoreJson(MANY)).toBeUndefined();
  });
});

describe("filling in a missing description", () => {
  it("should list a LinkedIn job that arrived without one", () => {
    addJob({ source: "linkedin-guest", description: "" });

    expect(jobs.needingDescription(MANY)).toHaveLength(ONE);
  });

  it("should not list a job from a source that ships its description", () => {
    addJob({ source: "remotive", description: "" });

    expect(jobs.needingDescription(MANY)).toHaveLength(NONE);
  });

  it("should stop listing it once the description is filled in", () => {
    const id = addJob({ source: "linkedin-guest", description: "" });
    jobs.saveDescription(id, "Now it has one");

    expect(jobs.needingDescription(MANY)).toHaveLength(NONE);
  });

  it("should store the description it was given", () => {
    const id = addJob({ source: "linkedin-guest", description: "" });
    jobs.saveDescription(id, "Now it has one");

    expect(jobs.byId(id)?.description).toBe("Now it has one");
  });

  it("should honour the limit, so one pass cannot fetch hundreds of pages", () => {
    addJob({ source: "linkedin-guest", description: "", url: "https://example.com/a" });
    addJob({
      source: "linkedin-guest",
      description: "",
      title: "Other",
      url: "https://example.com/b",
    });

    expect(jobs.needingDescription(ONE)).toHaveLength(ONE);
  });
});

describe("publishing to the board", () => {
  it("should offer a scored job that has no card yet", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, "{}", "scored");

    expect(jobs.readyForBoard()).toHaveLength(ONE);
  });

  it("should stop offering it once a card is attached", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, "{}", "scored");
    jobs.attachCard(id, "card-1");

    expect(jobs.readyForBoard()).toHaveLength(NONE);
  });

  it("should put the job on the board when a card is attached", () => {
    const id = addJob();
    jobs.attachCard(id, "card-1");

    expect(jobs.byId(id)).toMatchObject({ trello_card_id: "card-1", status: "on_board" });
  });

  it("should offer the highest scoring job first", () => {
    const low = addJob({ url: "https://example.com/a" });
    const high = addJob({ title: "Lead", url: "https://example.com/b" });
    jobs.saveScore(low, LOW_SCORE, "{}", "scored");
    jobs.saveScore(high, HIGH_SCORE, "{}", "scored");

    expect(jobs.readyForBoard()[0]?.id).toBe(high);
  });

  it("should count what is on the board", () => {
    jobs.attachCard(addJob(), "card-1");

    expect(jobs.countOnBoard()).toBe(ONE);
  });

  it("should count nothing on an empty board", () => {
    expect(jobs.countOnBoard()).toBe(NONE);
  });

  it("should count every job it holds, whatever its status", () => {
    jobs.attachCard(addJob(), "card-1");
    addJob({ title: "Other", url: "https://example.com/b" });

    expect(jobs.countAll()).toBe(2);
  });

  it("should count nothing in an empty database", () => {
    expect(jobs.countAll()).toBe(NONE);
  });

  it("should find the jobs behind a set of cards", () => {
    jobs.attachCard(addJob(), "card-1");
    jobs.attachCard(addJob({ title: "Other", url: "https://example.com/b" }), "card-2");

    expect(jobs.byCardIds(new Set(["card-2"]))).toHaveLength(ONE);
  });

  it("should ignore a card the board knows and the database does not", () => {
    jobs.attachCard(addJob(), "card-1");

    expect(jobs.byCardIds(new Set(["card-9"]))).toHaveLength(NONE);
  });
});

describe("preparing an application", () => {
  it("should offer a boarded job scoring at or above the floor", () => {
    const id = addJob();
    jobs.saveScore(id, PACKAGE_FLOOR, "{}", "scored");
    jobs.attachCard(id, "card-1");

    expect(jobs.readyForPackaging(PACKAGE_FLOOR)).toHaveLength(ONE);
  });

  it("should not offer one scoring below the floor", () => {
    const id = addJob();
    jobs.saveScore(id, LOW_SCORE, "{}", "scored");
    jobs.attachCard(id, "card-1");

    expect(jobs.readyForPackaging(PACKAGE_FLOOR)).toHaveLength(NONE);
  });

  it("should stop offering one whose package has been built", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, "{}", "scored");
    jobs.attachCard(id, "card-1");
    jobs.savePackageDir(id, "out/packages/1-acme");

    expect(jobs.readyForPackaging(PACKAGE_FLOOR)).toHaveLength(NONE);
  });

  it("should remember where the package was written", () => {
    const id = addJob();
    jobs.savePackageDir(id, "out/packages/1-acme");

    expect(jobs.byId(id)?.package_dir).toBe("out/packages/1-acme");
  });
});

describe("the approval flow", () => {
  it("should find the job behind a card that has not been presented yet", () => {
    const id = addJob();
    jobs.attachCard(id, "card-1");

    expect(jobs.awaitingApprovalByCard("card-1")?.id).toBe(id);
  });

  it("should stop offering it once it has been presented", () => {
    const id = addJob();
    jobs.attachCard(id, "card-1");
    jobs.markApprovalNotified(id);

    expect(jobs.awaitingApprovalByCard("card-1")).toBeUndefined();
  });

  it("should clear the flag for a card that left the column", () => {
    const id = addJob();
    jobs.attachCard(id, "card-1");
    jobs.markApprovalNotified(id);

    jobs.clearApprovalFlagExcept(["card-2"]);

    expect(jobs.awaitingApprovalByCard("card-1")?.id).toBe(id);
  });

  it("should keep the flag for a card still in the column", () => {
    const id = addJob();
    jobs.attachCard(id, "card-1");
    jobs.markApprovalNotified(id);

    jobs.clearApprovalFlagExcept(["card-1"]);

    expect(jobs.awaitingApprovalByCard("card-1")).toBeUndefined();
  });

  it("should keep the flags of several cards still in the column", () => {
    const first = addJob();
    const second = addJob({ title: "Lead", url: "https://example.com/b" });
    jobs.attachCard(first, "card-1");
    jobs.attachCard(second, "card-2");
    jobs.markApprovalNotified(first);
    jobs.markApprovalNotified(second);

    jobs.clearApprovalFlagExcept(["card-1", "card-2"]);

    expect(jobs.awaitingApprovalByCard("card-1")).toBeUndefined();
    expect(jobs.awaitingApprovalByCard("card-2")).toBeUndefined();
  });

  it("should clear only the card that left, when several are listed", () => {
    const stayed = addJob();
    const left = addJob({ title: "Lead", url: "https://example.com/b" });
    jobs.attachCard(stayed, "card-1");
    jobs.attachCard(left, "card-2");
    jobs.markApprovalNotified(stayed);
    jobs.markApprovalNotified(left);

    jobs.clearApprovalFlagExcept(["card-1", "card-3"]);

    expect(jobs.awaitingApprovalByCard("card-1")).toBeUndefined();
    expect(jobs.awaitingApprovalByCard("card-2")?.id).toBe(left);
  });

  it("should clear every flag when the column is empty", () => {
    const id = addJob();
    jobs.attachCard(id, "card-1");
    jobs.markApprovalNotified(id);

    jobs.clearApprovalFlagExcept([]);

    expect(jobs.awaitingApprovalByCard("card-1")?.id).toBe(id);
  });

  it("should record when a job was applied to", () => {
    const id = addJob();
    jobs.markApplied(id);

    expect(jobs.byId(id)).toMatchObject({ status: "applied" });
    expect(jobs.byId(id)?.applied_at).not.toBeNull();
  });

  it("should set a status it is given", () => {
    const id = addJob();
    jobs.setStatus(id, "closed");

    expect(jobs.byId(id)?.status).toBe("closed");
  });

  it("should list the applications still in play, newest first", () => {
    const older = addJob();
    const newer = addJob({ title: "Lead", url: "https://example.com/b" });
    jobs.markApplied(older);
    jobs.markApplied(newer);

    expect(jobs.activeApplications(MANY).map((job) => job.id)).toEqual([newer, older]);
  });

  it("should leave a closed job out of the active list", () => {
    const id = addJob();
    jobs.setStatus(id, "closed");

    expect(jobs.activeApplications(MANY)).toHaveLength(NONE);
  });
});

describe("what the tools print", () => {
  it("should list what is on the board", () => {
    const id = addJob();
    jobs.saveScore(id, HIGH_SCORE, "{}", "scored");
    jobs.attachCard(id, "card-1");

    expect(jobs.onBoard()).toEqual([
      { id, title: "Frontend Engineer", company: "Acme", location: "", score: HIGH_SCORE },
    ]);
  });

  it("should list what was archived, with the scorer's reasoning", () => {
    const id = addJob();
    jobs.saveScore(id, LOW_SCORE, '{"summary":"wrong country"}', "archived");

    expect(jobs.archived()).toEqual([
      {
        title: "Frontend Engineer",
        company: "Acme",
        location: "",
        score: LOW_SCORE,
        score_json: '{"summary":"wrong country"}',
      },
    ]);
  });

  it("should tally the jobs by status", () => {
    jobs.saveScore(addJob(), LOW_SCORE, "{}", "archived");
    addJob({ title: "Other", url: "https://example.com/b" });

    expect(jobs.countsByStatus()).toEqual([
      { status: "archived", count: ONE },
      { status: "new", count: ONE },
    ]);
  });
});

describe("the run ledger", () => {
  it("should sum the passes recorded since a moment", () => {
    sqliteRunsRepository.record({ fetched: MANY, relevant: TWO, added: ONE, boarded: ONE });
    sqliteRunsRepository.record({ fetched: MANY, relevant: TWO, added: ONE, boarded: NONE });

    expect(sqliteRunsRepository.totalsSince("2000-01-01")).toEqual({
      passes: TWO,
      fetched: MANY + MANY,
      relevant: TWO + TWO,
      added: TWO,
      boarded: ONE,
    });
  });

  it("should report zeros rather than nulls when nothing was recorded", () => {
    expect(sqliteRunsRepository.totalsSince("2000-01-01")).toEqual({
      passes: NONE,
      fetched: NONE,
      relevant: NONE,
      added: NONE,
      boarded: NONE,
    });
  });

  it("should leave out a pass older than the moment asked about", () => {
    sqliteRunsRepository.record({ fetched: MANY, relevant: TWO, added: ONE, boarded: ONE });

    expect(sqliteRunsRepository.totalsSince("2999-01-01").passes).toBe(NONE);
  });
});

describe("what survives a restart", () => {
  it("should hand back a value it was given", () => {
    sqliteBotStateRepository.set("daily_report_sent_on", "2026-08-05");

    expect(sqliteBotStateRepository.get("daily_report_sent_on")).toBe("2026-08-05");
  });

  it("should report nothing for a key never set", () => {
    expect(sqliteBotStateRepository.get("never")).toBeUndefined();
  });

  it("should overwrite a key rather than fail on the second write", () => {
    sqliteBotStateRepository.set("day", "monday");
    sqliteBotStateRepository.set("day", "tuesday");

    expect(sqliteBotStateRepository.get("day")).toBe("tuesday");
  });
});

describe("the mail dedup ledger", () => {
  it("should not claim to have seen a message it has not", () => {
    expect(sqliteMailRepository.wasProcessed("<abc@mail>")).toBe(false);
  });

  it("should remember a message it has processed", () => {
    sqliteMailRepository.markProcessed("<abc@mail>");

    expect(sqliteMailRepository.wasProcessed("<abc@mail>")).toBe(true);
  });

  it("should survive being told about the same message twice", () => {
    sqliteMailRepository.markProcessed("<abc@mail>");

    expect(() => sqliteMailRepository.markProcessed("<abc@mail>")).not.toThrow();
  });
});
