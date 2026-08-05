import { vi } from "vitest";


type SleepModule = typeof import("#shared/timing/sleep.ts");

export class SleepStub {
  public sleepSpy = vi.fn<SleepModule["sleep"]>();

  public readonly module: SleepModule;

  public constructor() {
    this.sleepSpy.mockResolvedValue(undefined);

    this.module = {
      sleep: (ms) => this.sleepSpy(ms),
    };
  }

  public waits(): number[] {
    return this.sleepSpy.mock.calls.map(([ms]) => ms);
  }
}
