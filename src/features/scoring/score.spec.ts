import { beforeEach, describe, expect, it, vi } from "vitest";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import type { ScorableJob } from "#shared/repository/repository-contract.ts";


const repository = new RepositoryStub();

const scoreJobsSpy = vi.fn();

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#scoring/io/score-batch.ts", () => ({
  scoreJobs: (rows: unknown) => scoreJobsSpy(rows),
}));

const loadScore = async () => {
  vi.resetModules();

  return import("#scoring/score.ts");
};

const row = (id: number): ScorableJob => ({
  id,
  title: `Job ${id}`,
  company: "Acme",
  location: "Tbilisi",
  salary: "",
  tags: "",
  description: "",
});

describe("scoreNew()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    scoreJobsSpy.mockReturnValue({ scored: 0, archived: 0 });
    repository.jobs.unscored.mockReturnValue([]);
  });

  it("should score every job that has no score yet", async () => {
    const rows = [row(1), row(2)];
    repository.jobs.unscored.mockReturnValue(rows);

    const { scoreNew } = await loadScore();
    await scoreNew();

    expect(scoreJobsSpy).toHaveBeenCalledWith(rows);
  });

  it("should report the tally the batch run produced", async () => {
    scoreJobsSpy.mockReturnValue({ scored: 3, archived: 5 });

    const { scoreNew } = await loadScore();

    expect(await scoreNew()).toEqual({ scored: 3, archived: 5 });
  });

  it("should not score anything merely because the module was imported", async () => {
    await loadScore();

    expect(scoreJobsSpy).not.toHaveBeenCalled();
  });
});

describe("scoreOne()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    scoreJobsSpy.mockReturnValue({ scored: 1, archived: 0 });
    repository.jobs.scorableById.mockReturnValue(row(7));
    repository.jobs.scoreJson.mockReturnValue('{"id":7,"score":82}');
  });

  it("should score the one job it was asked about", async () => {
    const { scoreOne } = await loadScore();
    await scoreOne(7);

    expect(scoreJobsSpy).toHaveBeenCalledWith([row(7)]);
  });

  it("should read the verdict back from storage, so it reports what was written", async () => {
    const { scoreOne } = await loadScore();

    expect(await scoreOne(7)).toMatchObject({ id: 7, score: 82 });
  });

  it("should report nothing when the batch scored nothing, rather than an older verdict", async () => {
    scoreJobsSpy.mockReturnValue({ scored: 0, archived: 0, failedBatches: 1 });

    const { scoreOne } = await loadScore();

    expect(await scoreOne(7)).toBeNull();
  });

  it("should not even read storage when the batch scored nothing", async () => {
    scoreJobsSpy.mockReturnValue({ scored: 0, archived: 0, failedBatches: 1 });

    const { scoreOne } = await loadScore();
    await scoreOne(7);

    expect(repository.jobs.scoreJson).not.toHaveBeenCalled();
  });

  it("should report an archived verdict too, which is a verdict like any other", async () => {
    scoreJobsSpy.mockReturnValue({ scored: 0, archived: 1, failedBatches: 0 });

    const { scoreOne } = await loadScore();

    expect(await scoreOne(7)).toMatchObject({ id: 7, score: 82 });
  });

  it("should read the verdict of the job it scored", async () => {
    const { scoreOne } = await loadScore();
    await scoreOne(7);

    expect(repository.jobs.scoreJson).toHaveBeenCalledWith(7);
  });

  it("should answer nothing for a job that is not there", async () => {
    repository.jobs.scorableById.mockReturnValue(undefined);

    const { scoreOne } = await loadScore();

    expect(await scoreOne(99)).toBeNull();
  });

  it("should not call the scorer for a job that is not there", async () => {
    repository.jobs.scorableById.mockReturnValue(undefined);

    const { scoreOne } = await loadScore();
    await scoreOne(99);

    expect(scoreJobsSpy).not.toHaveBeenCalled();
  });

  it("should answer nothing when the batch stored no verdict", async () => {
    repository.jobs.scoreJson.mockReturnValue(undefined);

    const { scoreOne } = await loadScore();

    expect(await scoreOne(7)).toBeNull();
  });
});
