import { vi } from "vitest";


type ScoreModule = typeof import("#scoring/score.ts");

const NOTHING = 0;

export class ScoreStub {
  public scoreNewSpy = vi.fn<ScoreModule["scoreNew"]>();
  public scoreOneSpy = vi.fn<ScoreModule["scoreOne"]>();

  public readonly module: ScoreModule;

  public constructor() {
    this.scoreNewSpy.mockResolvedValue({
      scored: NOTHING,
      archived: NOTHING,
      failedBatches: NOTHING,
    });
    this.scoreOneSpy.mockResolvedValue(null);

    this.module = {
      scoreNew: () => this.scoreNewSpy(),
      scoreOne: (jobId) => this.scoreOneSpy(jobId),
    };
  }
}
