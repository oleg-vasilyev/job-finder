import { describe, expect, it } from "vitest";
import { createPendingCancel } from "#bot/io/chat/pending-cancel.ts";


describe("createPendingCancel()", () => {
  it("should start disarmed", () => {
    expect(createPendingCancel().isArmed).toBe(false);
  });

  it("should be armed once a job is set", () => {
    const pending = createPendingCancel();
    pending.arm(7);

    expect(pending.isArmed).toBe(true);
  });

  it("should hand back the job it was armed with", () => {
    const pending = createPendingCancel();
    pending.arm(7);

    expect(pending.take()).toBe(7);
  });

  it("should disarm once the job is taken", () => {
    const pending = createPendingCancel();
    pending.arm(7);
    pending.take();

    expect(pending.isArmed).toBe(false);
  });

  it("should hand back nothing when it was never armed", () => {
    expect(createPendingCancel().take()).toBeNull();
  });

  it("should hand back nothing the second time", () => {
    const pending = createPendingCancel();
    pending.arm(7);
    pending.take();

    expect(pending.take()).toBeNull();
  });

  it("should keep only the latest job when armed twice", () => {
    const pending = createPendingCancel();
    pending.arm(7);
    pending.arm(8);

    expect(pending.take()).toBe(8);
  });

  it("should be armed by job zero, which is a job like any other", () => {
    const pending = createPendingCancel();
    pending.arm(0);

    expect(pending.isArmed).toBe(true);
  });

  it("should give two listeners their own state", () => {
    const first = createPendingCancel();
    const second = createPendingCancel();
    first.arm(7);

    expect(second.isArmed).toBe(false);
  });
});
