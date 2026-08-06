import { beforeEach, describe, expect, it, vi } from "vitest";
import { ERROR_CHARS_IN_CHAT } from "#bot/domain/chat-error-cap.ts";
import { BoardStub } from "#board/board.stub.ts";
import { PackageStub } from "#application/package.stub.ts";
import { ScoreStub } from "#scoring/score.stub.ts";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import { BoardListsStub } from "#shared/trello/board-lists.stub.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import type { JobRecord, ReviewCard } from "#shared/repository/repository-contract.ts";
import type { ScoreResult } from "#scoring/domain/score-result.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const REVIEW_THROTTLE_MS = 200;
const repository = new RepositoryStub();
const sleeping = new SleepStub();
const telegram = new TelegramClientStub();
const boarding = new BoardStub();
const packaging = new PackageStub();
const scoring = new ScoreStub();
const trello = new TrelloClientStub();
const boardLists = new BoardListsStub();

const toScoreAnalysisSpy = vi.fn();
const fetchJobByUrlSpy = vi.fn();
const moveCardSpy = vi.fn();
const reviewMessageSpy = vi.fn();

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/timing/sleep.ts", () => sleeping.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#shared/trello/board-lists.ts", () => boardLists.module);

vi.mock("#application/package.ts", () => packaging.module);

vi.mock("#board/board.ts", () => boarding.module);

vi.mock("#board/domain/score-analysis.ts", () => ({
  toScoreAnalysis: (scoreJson: unknown) => toScoreAnalysisSpy(scoreJson),
}));

vi.mock("#ingest/fetch-job.ts", () => ({ fetchJobByUrl: (url: string) => fetchJobByUrlSpy(url) }));

vi.mock("#scoring/score.ts", () => scoring.module);

vi.mock("#bot/io/chat/card-moves.ts", () => ({
  moveCard: (job: unknown, column: string) => moveCardSpy(job, column),
}));

vi.mock("#bot/render/review-card.ts", () => ({
  reviewMessage: (job: unknown, analysis: unknown) => reviewMessageSpy(job, analysis),
}));

const { addJobByUrl, cancelWithReason, sendReviewCards, watchReadyToApprove } = await import(
  "#bot/io/chat/flows.ts"
);

const verdict = (fields: Partial<ScoreResult> = {}): ScoreResult => ({
  id: 7,
  score: 82,
  role_type: "ic",
  matched: [],
  gaps: [],
  red_flags: [],
  summary: "A frontend lead role.",
  ...fields,
});

const URL = "https://boards.greenhouse.io/acme/jobs/4055";

const rawJob = (fields: Partial<RawJob> = {}): RawJob => ({
  source: "greenhouse",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: URL,
  ...fields,
});

const job = (fields: Partial<JobRecord> = {}): JobRecord =>
  ({
    id: 7,
    title: "Senior Frontend Engineer",
    company: "Acme",
    status: "scored",
    trello_card_id: "card-1",
    ...fields,
  }) as JobRecord;

const reviewJob = (fields: Partial<ReviewCard> = {}): ReviewCard =>
  ({ id: 7, title: "Senior Frontend Engineer", company: "Acme", score_json: null, ...fields }) as ReviewCard;

const textsSent = (): string[] => telegram.sendTelegramSpy.mock.calls.map(([text]) => text);

const resetAll = (): void => {
  vi.clearAllMocks();

  telegram.sendTelegramSpy.mockResolvedValue(undefined);
  trello.trelloSpy.mockResolvedValue([]);
  boardLists.listIdByNameSpy.mockResolvedValue("list-1");
  sleeping.sleepSpy.mockResolvedValue(undefined);
  repository.jobs.findByUrl.mockReturnValue(undefined);
  repository.jobs.insert.mockReturnValue(true);
  repository.jobs.latestIdByUrl.mockReturnValue(7);
  repository.jobs.byId.mockReturnValue(job());
  repository.jobs.byCardIds.mockReturnValue([]);
  repository.jobs.awaitingApprovalByCard.mockReturnValue(undefined);
  fetchJobByUrlSpy.mockResolvedValue(rawJob());
  scoring.scoreOneSpy.mockResolvedValue(null);
  boarding.syncBoardSpy.mockResolvedValue({ boarded: [], failed: 0 });
  packaging.presentForApprovalSpy.mockResolvedValue(undefined);
  toScoreAnalysisSpy.mockReturnValue({ matched: [], gaps: [], redFlags: [] });
  reviewMessageSpy.mockReturnValue({ text: "a card", keyboard: [] });
};

describe("addJobByUrl()", () => {
  beforeEach(resetAll);

  it("should refuse a job that is already in the pipeline", async () => {
    repository.jobs.findByUrl.mockReturnValue(job({ status: JobStatus.OnBoard }));

    await addJobByUrl(URL);

    expect(telegram.textSent()).toBe(
      "Already in the pipeline: #7 Senior Frontend Engineer — Acme (status: on_board)"
    );
  });

  it("should not fetch a job it already has", async () => {
    repository.jobs.findByUrl.mockReturnValue(job());

    await addJobByUrl(URL);

    expect(fetchJobByUrlSpy).not.toHaveBeenCalled();
  });

  it("should say it is fetching before the slow part", async () => {
    await addJobByUrl(URL);

    expect(textsSent()[0]).toBe("Fetching the job description…");
  });

  it("should fetch the URL it was given", async () => {
    await addJobByUrl(URL);

    expect(fetchJobByUrlSpy).toHaveBeenCalledWith(URL);
  });

  it("should give up on a page it could not read", async () => {
    fetchJobByUrlSpy.mockResolvedValue(rawJob({ title: "" }));

    await addJobByUrl(URL);

    expect(textsSent()).toContain(
      "Couldn't parse the page — send a direct link to the job posting."
    );
  });

  it("should not store a page it could not read", async () => {
    fetchJobByUrlSpy.mockResolvedValue(rawJob({ title: "" }));

    await addJobByUrl(URL);

    expect(repository.jobs.insert).not.toHaveBeenCalled();
  });

  it("should store the job it fetched", async () => {
    await addJobByUrl(URL);

    expect(repository.jobs.insert).toHaveBeenCalledWith(rawJob());
  });

  it("should say so when the fingerprint turns out to be a duplicate", async () => {
    repository.jobs.insert.mockReturnValue(false);

    await addJobByUrl(URL);

    expect(textsSent()).toContain(
      "Looks like this job is already tracked: Senior Frontend Engineer — Acme"
    );
  });

  it("should say so when the row it just wrote cannot be found", async () => {
    repository.jobs.latestIdByUrl.mockReturnValue(undefined);

    await addJobByUrl(URL);

    expect(textsSent()).toContain("Inserted but not found in the DB — odd, check the logs.");
  });

  it("should announce the job with its location", async () => {
    await addJobByUrl(URL);

    expect(textsSent()).toContain("Found: Senior Frontend Engineer — Acme (Tbilisi). Scoring…");
  });

  it("should announce a job whose location the posting never stated", async () => {
    fetchJobByUrlSpy.mockResolvedValue(rawJob({ location: "" }));

    await addJobByUrl(URL);

    expect(textsSent()).toContain("Found: Senior Frontend Engineer — Acme. Scoring…");
  });

  it("should score the job it stored", async () => {
    await addJobByUrl(URL);

    expect(scoring.scoreOneSpy).toHaveBeenCalledWith(7);
  });

  it("should report the verdict", async () => {
    scoring.scoreOneSpy.mockResolvedValue(verdict({ summary: "A frontend lead role." }));

    await addJobByUrl(URL);

    expect(textsSent()).toContain("Score 82. A frontend lead role.\n\nBuilding the package…");
  });

  it("should list the red flags when the scorer raised any", async () => {
    scoring.scoreOneSpy.mockResolvedValue(
      verdict({
        score: 62,
        summary: "Remote but far.",
        red_flags: ["salary below floor", "foreign language"],
      })
    );

    await addJobByUrl(URL);

    expect(textsSent()).toContain(
      "Score 62. Remote but far.\nRed flags: salary below floor, foreign language\n\nBuilding the package…"
    );
  });

  it("should report a verdict the scorer sent with no red-flag list at all", async () => {
    scoring.scoreOneSpy.mockResolvedValue(verdict({ summary: "A frontend lead role." }));

    await addJobByUrl(URL);

    expect(textsSent()).toContain("Score 82. A frontend lead role.\n\nBuilding the package…");
  });

  it("should say nothing about a verdict the scorer never produced", async () => {
    await addJobByUrl(URL);

    expect(textsSent().some((text) => text.startsWith("Score "))).toBe(false);
  });

  it("should mark the job scored even when the score was low — a manual add is intent", async () => {
    await addJobByUrl(URL);

    expect(repository.jobs.setStatus).toHaveBeenCalledWith(7, "scored");
  });

  it("should put the job on the board", async () => {
    await addJobByUrl(URL);

    expect(boarding.syncBoardSpy).toHaveBeenCalledTimes(1);
  });

  it("should run the approval flow on the freshly boarded job", async () => {
    const boarded = job({ trello_card_id: "card-9" });
    repository.jobs.byId.mockReturnValue(boarded);

    await addJobByUrl(URL);

    expect(packaging.presentForApprovalSpy).toHaveBeenCalledWith(boarded);
  });

  it("should board the job before presenting it, so the card exists", async () => {
    await addJobByUrl(URL);

    expect(boarding.syncBoardSpy.mock.invocationCallOrder[0]).toBeLessThan(
      packaging.presentForApprovalSpy.mock.invocationCallOrder[0] ?? Infinity
    );
  });
});

describe("sendReviewCards()", () => {
  beforeEach(resetAll);

  it("should look up the review column", async () => {
    await sendReviewCards();

    expect(boardLists.listIdByNameSpy).toHaveBeenCalledWith(COLUMNS.review);
  });

  it("should read the cards in that column", async () => {
    await sendReviewCards();

    expect(trello.trelloSpy).toHaveBeenCalledWith("/lists/list-1/cards?fields=id", undefined, undefined);
  });

  it("should say the column is empty when it is", async () => {
    await sendReviewCards();

    expect(telegram.textSent()).toBe('"Review" is empty.');
  });

  it("should send no cards when the column is empty", async () => {
    await sendReviewCards();

    expect(reviewMessageSpy).not.toHaveBeenCalled();
  });

  it("should count the jobs it is about to send", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }, { id: "card-2" }]);
    repository.jobs.byCardIds.mockReturnValue([reviewJob(), reviewJob({ id: 8 })]);

    await sendReviewCards();

    expect(textsSent()[0]).toBe('2 card(s) in "Review":');
  });

  it("should look the jobs up by the cards it found", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }, { id: "card-2" }]);

    await sendReviewCards();

    expect(repository.jobs.byCardIds).toHaveBeenCalledWith(new Set(["card-1", "card-2"]));
  });

  it("should render each job's card from its stored verdict", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    const listed = reviewJob({ score_json: '{"summary":"Good."}' });
    repository.jobs.byCardIds.mockReturnValue([listed]);

    await sendReviewCards();

    expect(toScoreAnalysisSpy).toHaveBeenCalledWith('{"summary":"Good."}');
  });

  it("should send the rendered card with its buttons", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.byCardIds.mockReturnValue([reviewJob()]);
    reviewMessageSpy.mockReturnValue({ text: "a card", keyboard: [[{ text: "🔗 Job" }]] });

    await sendReviewCards();

    expect(telegram.sendTelegramSpy).toHaveBeenCalledWith("a card", {
      reply_markup: { inline_keyboard: [[{ text: "🔗 Job" }]] },
    });
  });

  it("should pause between cards, so Telegram does not rate-limit the batch", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }, { id: "card-2" }]);
    repository.jobs.byCardIds.mockReturnValue([reviewJob(), reviewJob({ id: 8 })]);

    await sendReviewCards();

    expect(sleeping.waits()).toEqual([REVIEW_THROTTLE_MS, REVIEW_THROTTLE_MS]);
  });

  it("should send a card for every job, not only the first", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }, { id: "card-2" }]);
    repository.jobs.byCardIds.mockReturnValue([reviewJob(), reviewJob({ id: 8 })]);

    await sendReviewCards();

    expect(reviewMessageSpy).toHaveBeenCalledTimes(2);
  });
});

describe("cancelWithReason()", () => {
  beforeEach(resetAll);

  it("should say so when the job is gone", async () => {
    repository.jobs.byId.mockReturnValue(undefined);

    await cancelWithReason(7, "salary too low");

    expect(telegram.textSent()).toBe("Job #7 not found.");
  });

  it("should change nothing about a job that is gone", async () => {
    repository.jobs.byId.mockReturnValue(undefined);

    await cancelWithReason(7, "salary too low");

    expect(repository.jobs.setStatus).not.toHaveBeenCalled();
  });

  it("should write the reason onto the card", async () => {
    await cancelWithReason(7, "salary too low");

    expect(trello.trelloSpy).toHaveBeenCalledWith("/cards/card-1/actions/comments", "POST", {
      text: "**Cancelled** — salary too low",
    });
  });

  it("should archive the card", async () => {
    await cancelWithReason(7, "salary too low");

    expect(moveCardSpy).toHaveBeenCalledWith(job(), COLUMNS.rejected);
  });

  it("should record the job as skipped", async () => {
    await cancelWithReason(7, "salary too low");

    expect(repository.jobs.setStatus).toHaveBeenCalledWith(7, "skipped");
  });

  it("should confirm the cancellation", async () => {
    await cancelWithReason(7, "salary too low");

    expect(telegram.textSent()).toBe(
      "Cancelled Senior Frontend Engineer — Acme. Reason saved to the card."
    );
  });

  it("should still skip a job that never reached the board", async () => {
    repository.jobs.byId.mockReturnValue(job({ trello_card_id: null }));

    await cancelWithReason(7, "salary too low");

    expect(repository.jobs.setStatus).toHaveBeenCalledWith(7, "skipped");
  });

  it("should write no comment for a job that never reached the board", async () => {
    repository.jobs.byId.mockReturnValue(job({ trello_card_id: null }));

    await cancelWithReason(7, "salary too low");

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });
});

describe("watchReadyToApprove()", () => {
  beforeEach(resetAll);

  it("should look up the approval column", async () => {
    await watchReadyToApprove();

    expect(boardLists.listIdByNameSpy).toHaveBeenCalledWith(COLUMNS.readyToApprove);
  });

  it("should ignore a card no job is waiting on", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);

    await watchReadyToApprove();

    expect(packaging.presentForApprovalSpy).not.toHaveBeenCalled();
  });

  it("should announce a card that was dragged in by hand", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());

    await watchReadyToApprove();

    expect(textsSent()[0]).toBe(
      'Dragged into "Ready to approve": Senior Frontend Engineer — Acme. Preparing…'
    );
  });

  it("should run the approval flow on it", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());

    await watchReadyToApprove();

    expect(packaging.presentForApprovalSpy).toHaveBeenCalledWith(job());
  });

  it("should report a job it could not prepare", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());
    packaging.presentForApprovalSpy.mockRejectedValue(new Error("chrome is missing"));

    await watchReadyToApprove();

    expect(textsSent()[1]).toContain("Couldn't prepare #7: chrome is missing");
  });

  it("should cut a runaway failure message", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());
    packaging.presentForApprovalSpy.mockRejectedValue(new Error("e".repeat(500)));

    await watchReadyToApprove();

    const [firstLine] = (textsSent()[1] ?? "").split("\n");

    expect(firstLine).toHaveLength("Couldn't prepare #7: ".length + ERROR_CHARS_IN_CHAT);
  });

  it("should say how to try again, the card being the only way back in", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());
    packaging.presentForApprovalSpy.mockRejectedValue(new Error("chrome is missing"));

    await watchReadyToApprove();

    expect(textsSent()[1]).toContain('Drag the card out of "Ready to approve" and back in');
  });

  it("should mark the card spoken for before speaking, not after", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());
    packaging.presentForApprovalSpy.mockRejectedValue(new Error("chrome is missing"));

    await watchReadyToApprove();

    expect(repository.jobs.markApprovalNotified).toHaveBeenCalledWith(7);
  });

  it("should carry on to the next card after one fails", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }, { id: "card-2" }]);
    repository.jobs.awaitingApprovalByCard.mockReturnValue(job());
    packaging.presentForApprovalSpy.mockRejectedValueOnce(new Error("chrome is missing"));

    await watchReadyToApprove();

    expect(packaging.presentForApprovalSpy).toHaveBeenCalledTimes(2);
  });

  it("should clear the waiting flag for every job whose card left the column", async () => {
    trello.trelloSpy.mockResolvedValue([{ id: "card-1" }, { id: "card-2" }]);

    await watchReadyToApprove();

    expect(repository.jobs.clearApprovalFlagExcept).toHaveBeenCalledWith(["card-1", "card-2"]);
  });

  it("should clear the flag for everything when the column is empty", async () => {
    await watchReadyToApprove();

    expect(repository.jobs.clearApprovalFlagExcept).toHaveBeenCalledWith([]);
  });
});
