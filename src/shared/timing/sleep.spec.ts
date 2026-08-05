import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "#shared/timing/sleep.ts";


describe("sleep()", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should not be finished before the time is up", async () => {
    let done = false;
    void sleep(1000).then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(999);

    expect(done).toBe(false);
  });

  it("should be finished once the time is up", async () => {
    let done = false;
    void sleep(1000).then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(1000);

    expect(done).toBe(true);
  });

  it("should wait the time it was given, not a fixed one", async () => {
    let done = false;
    void sleep(5000).then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(1000);

    expect(done).toBe(false);
  });

  it("should resolve with nothing to say", async () => {
    const waiting = sleep(0);

    await vi.advanceTimersByTimeAsync(0);

    expect(await waiting).toBeUndefined();
  });
});
