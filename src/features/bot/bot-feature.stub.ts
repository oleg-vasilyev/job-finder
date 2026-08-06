import { vi } from "vitest";
import type { Scheduler } from "#bot/io/scheduler.ts";


type BotFeatureModule = typeof import("#bot/bot-feature.ts");

export class BotFeatureStub {
  public createBotSpy = vi.fn<BotFeatureModule["createBot"]>();
  public startSpy = vi.fn<() => Promise<Scheduler>>();
  public pollOnceSpy = vi.fn<Scheduler["pollOnce"]>();
  public runDueChecksSpy = vi.fn<Scheduler["runDueChecks"]>();

  public readonly module: BotFeatureModule;

  public constructor() {
    const scheduler: Scheduler = {
      pollOnce: () => this.pollOnceSpy(),
      runDueChecks: () => this.runDueChecksSpy(),
    };

    this.pollOnceSpy.mockResolvedValue(undefined);
    this.runDueChecksSpy.mockResolvedValue(undefined);
    this.startSpy.mockResolvedValue(scheduler);
    this.createBotSpy.mockReturnValue({ start: () => this.startSpy() });

    this.module = { createBot: () => this.createBotSpy() };
  }

  public stopAfter(polls: number): void {
    let left = polls;
    this.pollOnceSpy.mockImplementation(() => {
      left -= 1;
      if (left < 0) {
        throw new Error("stop the loop");
      }

      return Promise.resolve();
    });
  }
}
