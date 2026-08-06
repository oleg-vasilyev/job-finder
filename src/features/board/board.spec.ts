import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import type { BoardCandidate } from "#shared/repository/repository-contract.ts";


const CARD_THROTTLE_MS = 300;

const configuration = new ConfigInstanceStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();
const sleeping = new SleepStub();
const trello = new TrelloClientStub();

const columnForScoreSpy = vi.fn();
const requireListIdSpy = vi.fn();
const toScoreAnalysisSpy = vi.fn();
const readBoardListsSpy = vi.fn();
const boardCardSpy = vi.fn();

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/timing/sleep.ts", () => sleeping.module);

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#board/domain/board-column.ts", () => ({
  columnForScore: (score: number, threshold: number) => columnForScoreSpy(score, threshold),
}));

vi.mock("#board/domain/score-analysis.ts", () => ({
  toScoreAnalysis: (scoreJson: unknown) => toScoreAnalysisSpy(scoreJson),
}));

vi.mock("#shared/trello/board-lists.ts", () => ({
  readBoardLists: () => readBoardListsSpy(),
  requireListId: (lists: unknown, name: string) => requireListIdSpy(lists, name),
  listIdByName: (name: string) => requireListIdSpy([], name),
}));

vi.mock("#board/render/board-card.ts", () => ({
  boardCard: (job: unknown, score: number, analysis: unknown) =>
    boardCardSpy(job, score, analysis),
}));

const loadBoard = async () => {
  vi.resetModules();

  return import("#board/board.ts");
};

const lists = [{ id: "list-1", name: "Inbox" }];

const row = (fields: Partial<BoardCandidate> = {}): BoardCandidate => ({
  id: 7,
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  salary: "$90k",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  source: "greenhouse",
  score: 82,
  score_json: '{"summary":"Good fit."}',
  ...fields,
});

describe("syncBoard()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configuration.config.thresholds.prepare = 75;
    repository.jobs.readyForBoard.mockReturnValue([]);
    readBoardListsSpy.mockResolvedValue(lists);
    toScoreAnalysisSpy.mockReturnValue({
      summary: "Good fit.",
      matched: [],
      gaps: [],
      redFlags: [],
    });
    columnForScoreSpy.mockReturnValue("Inbox");
    requireListIdSpy.mockReturnValue("list-1");
    boardCardSpy.mockReturnValue({ title: "[82] the title", description: "the description" });
    trello.trelloSpy.mockResolvedValue({ id: "card-1" });
  });

  it("should log under its own scope", async () => {
    await loadBoard();

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("board");
  });

  it("should board nothing when nothing is ready", async () => {
    const { syncBoard } = await loadBoard();

    expect(await syncBoard()).toEqual({ boarded: [], failed: 0 });
  });

  it("should create no card when nothing is ready", async () => {
    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should still read the columns, so a broken board is noticed on a quiet pass", async () => {
    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(readBoardListsSpy).toHaveBeenCalledTimes(1);
  });

  it("should read the columns once for the whole pass", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(readBoardListsSpy).toHaveBeenCalledTimes(1);
  });

  it("should read the verdict off the row it is boarding", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(toScoreAnalysisSpy).toHaveBeenCalledWith('{"summary":"Good fit."}');
  });

  it("should choose the column from the score and the configured threshold", async () => {
    configuration.config.thresholds.prepare = 90;
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(columnForScoreSpy).toHaveBeenCalledWith(82, 90);
  });

  it("should resolve the chosen column against the columns it read", async () => {
    columnForScoreSpy.mockReturnValue("Review");
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(requireListIdSpy).toHaveBeenCalledWith(lists, "Review");
  });

  it("should render the card from the row, its score and its analysis", async () => {
    const analysis = { summary: "Good fit.", matched: [], gaps: [], redFlags: [] };
    toScoreAnalysisSpy.mockReturnValue(analysis);
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(boardCardSpy).toHaveBeenCalledWith(row(), 82, analysis);
  });

  it("should create the card in the resolved column", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(trello.trelloSpy).toHaveBeenCalledWith("/cards", "POST", {
      idList: "list-1",
      name: "[82] the title",
      desc: "the description",
      pos: "bottom",
    });
  });

  it("should remember which card the job got, so the bot can move it later", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(repository.jobs.attachCard).toHaveBeenCalledWith(7, "card-1");
  });

  it("should report what it boarded", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();

    expect((await syncBoard()).boarded).toEqual([
      {
        id: 7,
        title: "Senior Frontend Engineer",
        company: "Acme",
        location: "Tbilisi",
        url: "https://boards.greenhouse.io/acme/jobs/4055",
        score: 82,
        summary: "Good fit.",
        list: "Inbox",
      },
    ]);
  });

  it("should report an empty summary for a job the scorer left one out of", async () => {
    toScoreAnalysisSpy.mockReturnValue({ matched: [], gaps: [], redFlags: [] });
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    const [boarded] = (await syncBoard()).boarded;

    expect(boarded?.summary).toBe("");
  });

  it("should report the column each job landed in", async () => {
    columnForScoreSpy.mockReturnValue("Review");
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();
    const [boarded] = (await syncBoard()).boarded;

    expect(boarded?.list).toBe("Review");
  });

  it("should board every job that is ready", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);

    const { syncBoard } = await loadBoard();

    expect((await syncBoard()).boarded).toHaveLength(2);
  });

  it("should wait between cards, so Trello does not start refusing them", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(sleeping.waits()).toEqual([CARD_THROTTLE_MS, CARD_THROTTLE_MS]);
  });

  it("should not wait when there was nothing to board", async () => {
    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(sleeping.sleepSpy).not.toHaveBeenCalled();
  });

  it("should say how many cards it created", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(logger.infoSpy).toHaveBeenCalledWith("2 cards created");
  });

  it("should carry on to the next job when one card is refused", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);
    trello.trelloSpy
      .mockRejectedValueOnce(new Error("HTTP 504 for Trello POST /cards: gateway timeout"))
      .mockResolvedValue({ id: "card-2" });

    const { syncBoard } = await loadBoard();

    expect((await syncBoard()).boarded).toHaveLength(1);
  });

  it("should count the cards it could not publish, so the pass can end non-zero", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);
    trello.trelloSpy.mockRejectedValue(new Error("gateway timeout"));

    const { syncBoard } = await loadBoard();

    expect((await syncBoard()).failed).toBe(2);
  });

  it("should name the job it could not publish and why", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 })]);
    trello.trelloSpy.mockRejectedValue(new Error("gateway timeout"));

    const { syncBoard } = await loadBoard();
    await syncBoard();

    expect(logger.errorSpy).toHaveBeenCalledWith("#7 not published — gateway timeout");
  });

  it("should keep a row with a corrupt verdict from costing the others their pass", async () => {
    repository.jobs.readyForBoard.mockReturnValue([row({ id: 7 }), row({ id: 8 })]);
    toScoreAnalysisSpy
      .mockImplementationOnce(() => {
        throw new SyntaxError("Unexpected end of JSON input");
      })
      .mockReturnValue({ summary: "Good fit.", matched: [], gaps: [], redFlags: [] });

    const { syncBoard } = await loadBoard();

    expect(await syncBoard()).toMatchObject({ failed: 1 });
  });

  it("should stop the pass when a column named in the code is missing", async () => {
    requireListIdSpy.mockImplementation(() => {
      throw new Error('Trello list "Inbox" not found on board');
    });
    repository.jobs.readyForBoard.mockReturnValue([row()]);

    const { syncBoard } = await loadBoard();

    await expect(syncBoard()).rejects.toThrow('Trello list "Inbox" not found on board');
  });

  it("should not board anything merely because the module was imported", async () => {
    await loadBoard();

    expect(repository.jobs.readyForBoard).not.toHaveBeenCalled();
  });
});
