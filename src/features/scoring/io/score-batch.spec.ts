import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClaudeCliStub } from "#shared/claude-cli/claude-cli.stub.ts";
import { JsonReplyStub } from "#shared/claude-cli/json-reply.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { ProfileFileStub } from "#shared/config/profile-file.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import type { ScorableJob } from "#shared/repository/repository-contract.ts";


const claude = new ClaudeCliStub();
const jsonReply = new JsonReplyStub();
const configuration = new ConfigInstanceStub();
const profile = new ProfileFileStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();

const isScoreResultSpy = vi.fn();
const routeScoreSpy = vi.fn();
const buildScoringPromptSpy = vi.fn();

vi.mock("#shared/claude-cli/claude-cli.ts", () => claude.module);

vi.mock("#shared/claude-cli/json-reply.ts", () => jsonReply.module);

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/config/profile-file.ts", () => profile.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#scoring/domain/score-result.ts", () => ({
  isScoreResult: (value: unknown) => isScoreResultSpy(value),
}));

vi.mock("#scoring/domain/score-routing.ts", () => ({
  routeScore: (score: number, threshold: number) => routeScoreSpy(score, threshold),
}));

vi.mock("#scoring/render/scoring-prompt.ts", () => ({
  buildScoringPrompt: (profileText: string, jobs: unknown) =>
    buildScoringPromptSpy(profileText, jobs),
}));

const { scoreJobs } = await import("#scoring/io/score-batch.ts");

const job = (id: number): ScorableJob => ({
  id,
  title: `Job ${id}`,
  company: "Acme",
  location: "Tbilisi",
  salary: "",
  tags: "",
  description: "",
});

const verdict = (id: number, score: number): Record<string, unknown> => ({ id, score });

describe("scoreJobs()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configuration.config.llm.scoreBatchSize = 2;
    configuration.config.thresholds.review = 60;
    profile.requireProfileTextSpy.mockReturnValue("the profile");
    claude.askClaudeSpy.mockReturnValue("[]");
    jsonReply.parseJsonReplySpy.mockReturnValue([]);
    isScoreResultSpy.mockReturnValue(true);
    routeScoreSpy.mockReturnValue("scored");
    buildScoringPromptSpy.mockReturnValue("the prompt");
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#scoring/io/score-batch.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("score");
  });

  it("should ask nothing when there is nothing to score", () => {
    expect(scoreJobs([])).toEqual({ scored: 0, archived: 0, failedBatches: 0 });
  });

  it("should not call the model for an empty list", () => {
    scoreJobs([]);

    expect(claude.askClaudeSpy).not.toHaveBeenCalled();
  });

  it("should read the profile once for the whole run, not once per batch", () => {
    scoreJobs([job(1), job(2), job(3), job(4), job(5)]);

    expect(profile.requireProfileTextSpy).toHaveBeenCalledTimes(1);
  });

  it("should split the rows into calls of the configured batch size", () => {
    scoreJobs([job(1), job(2), job(3), job(4), job(5)]);

    expect(claude.askClaudeSpy).toHaveBeenCalledTimes(3);
  });

  it("should send each batch whole, and the remainder as the last one", () => {
    scoreJobs([job(1), job(2), job(3)]);

    expect(
      buildScoringPromptSpy.mock.calls.map((call) =>
        (call[1] as ScorableJob[]).map((sent) => sent.id)
      )
    ).toEqual([[1, 2], [3]]);
  });

  it("should build every prompt from the profile it read", () => {
    scoreJobs([job(1)]);

    expect(buildScoringPromptSpy.mock.calls[0]?.[0]).toBe("the profile");
  });

  it("should send the built prompt to the model", () => {
    scoreJobs([job(1)]);

    expect(claude.promptGiven()).toBe("the prompt");
  });

  it("should parse the model's reply rather than read it directly", () => {
    claude.askClaudeSpy.mockReturnValue("```json\n[]\n```");

    scoreJobs([job(1)]);

    expect(jsonReply.parseJsonReplySpy).toHaveBeenCalledWith("```json\n[]\n```");
  });

  it("should route each score against the configured review threshold", () => {
    configuration.config.thresholds.review = 75;
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80)]);

    scoreJobs([job(1)]);

    expect(routeScoreSpy).toHaveBeenCalledWith(80, 75);
  });

  it("should save the score under the status the routing chose", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(4, 82)]);
    routeScoreSpy.mockReturnValue("archived");

    scoreJobs([job(4)]);

    expect(repository.jobs.saveScore).toHaveBeenCalledWith(4, 82, '{"id":4,"score":82}', "archived");
  });

  it("should store the whole verdict, not only the two fields it routes on", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([
      { id: 4, score: 82, summary: "A frontend lead role.", red_flags: [] },
    ]);

    scoreJobs([job(4)]);

    expect(repository.jobs.saveScore.mock.calls[0]?.[2]).toBe(
      '{"id":4,"score":82,"summary":"A frontend lead role.","red_flags":[]}'
    );
  });

  it("should count what it surfaced and what it archived", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80), verdict(2, 30), verdict(3, 20)]);
    routeScoreSpy
      .mockReturnValueOnce("scored")
      .mockReturnValueOnce("archived")
      .mockReturnValueOnce("archived");

    expect(scoreJobs([job(1), job(2)])).toEqual({ scored: 1, archived: 2, failedBatches: 0 });
  });

  it("should add up the batches rather than report only the last one", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80)]);

    expect(scoreJobs([job(1), job(2), job(3)])).toEqual({ scored: 2, archived: 0, failedBatches: 0 });
  });

  it("should skip a result the guard rejects", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80), verdict(2, 70)]);
    isScoreResultSpy.mockReturnValueOnce(false);

    scoreJobs([job(1), job(2)]);

    expect(repository.jobs.saveScore).toHaveBeenCalledTimes(1);
  });

  it("should not count a result it skipped", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80)]);
    isScoreResultSpy.mockReturnValue(false);

    expect(scoreJobs([job(1)])).toEqual({ scored: 0, archived: 0, failedBatches: 0 });
  });

  it("should check every result, not only the first", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80), verdict(2, 70)]);

    scoreJobs([job(1), job(2)]);

    expect(isScoreResultSpy).toHaveBeenCalledTimes(2);
  });

  it("should carry on with the next batch after one fails", () => {
    claude.askClaudeSpy.mockImplementationOnce(() => {
      throw new Error("claude is down");
    });
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(3, 80)]);

    expect(scoreJobs([job(1), job(2), job(3)])).toEqual({ scored: 1, archived: 0, failedBatches: 1 });
  });

  it("should count each batch it lost, so the pass can end non-zero", () => {
    claude.askClaudeSpy.mockImplementation(() => {
      throw new Error("claude is down");
    });

    expect(scoreJobs([job(1), job(2), job(3)]).failedBatches).toBe(2);
  });

  it("should log the failed batch with the reason", () => {
    claude.askClaudeSpy.mockImplementation(() => {
      throw new Error("claude is down");
    });

    scoreJobs([job(1)]);

    expect(logger.errorSpy).toHaveBeenCalledWith("batch at offset 0 failed — claude is down");
  });

  it("should name the offset of the batch that failed, not always the first", () => {
    claude.askClaudeSpy
      .mockReturnValueOnce("[]")
      .mockImplementationOnce(() => {
        throw new Error("claude is down");
      });

    scoreJobs([job(1), job(2), job(3)]);

    expect(logger.errorSpy).toHaveBeenCalledWith("batch at offset 2 failed — claude is down");
  });

  it("should keep the scores saved before a mid-batch failure", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80), verdict(2, 70)]);
    repository.jobs.saveScore.mockImplementationOnce(() => undefined).mockImplementationOnce(() => {
      throw new Error("database is locked");
    });

    expect(scoreJobs([job(1), job(2)])).toEqual({ scored: 1, archived: 0, failedBatches: 1 });
  });

  it("should number the batches from one in the progress log", () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80)]);

    scoreJobs([job(1), job(2), job(3)]);

    expect(logger.infoSpy.mock.calls.map(([line]) => line)).toContain("batch 2 done (1 jobs)");
  });

  it("should report the totals against the threshold that produced them", () => {
    configuration.config.thresholds.review = 75;
    jsonReply.parseJsonReplySpy.mockReturnValue([verdict(1, 80)]);

    scoreJobs([job(1)]);

    expect(logger.infoSpy).toHaveBeenCalledWith("1 interesting (>=75), 0 archived");
  });
});
