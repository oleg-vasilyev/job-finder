import { describe, expect, it } from "vitest";
import { CallbackAction } from "#shared/telegram/callback-actions.ts";
import { decodeCallbackData, encodeCallbackData } from "#shared/telegram/callback-data.ts";


describe("encodeCallbackData()", () => {
  it("should join the action and the job with a colon", () => {
    expect(encodeCallbackData(CallbackAction.Approve, 7)).toBe("approve:7");
  });

  it("should carry a long job id", () => {
    expect(encodeCallbackData(CallbackAction.Done, 123456)).toBe("done:123456");
  });

  it("should stay well inside the 64 bytes the Bot API allows, whichever button it is", () => {
    for (const action of Object.values(CallbackAction)) {
      expect(encodeCallbackData(action, 999999).length).toBeLessThan(64);
    }
  });
});

describe("decodeCallbackData()", () => {
  it("should read back what it encoded", () => {
    expect(decodeCallbackData(encodeCallbackData(CallbackAction.Approve, 7))).toEqual({
      action: "approve",
      jobId: 7,
    });
  });

  it("should read the action", () => {
    expect(decodeCallbackData("decline:7")?.action).toBe("decline");
  });

  it("should read the job id as a number", () => {
    expect(decodeCallbackData("decline:7")?.jobId).toBe(7);
  });

  it("should refuse a callback that carried no data", () => {
    expect(decodeCallbackData(undefined)).toBeNull();
  });

  it("should refuse an empty payload", () => {
    expect(decodeCallbackData("")).toBeNull();
  });

  it("should refuse a payload with no job on it", () => {
    expect(decodeCallbackData("approve")).toBeNull();
  });

  it("should refuse a payload whose job part is empty", () => {
    expect(decodeCallbackData("approve:")).toBeNull();
  });

  it("should refuse a payload with no action on it", () => {
    expect(decodeCallbackData(":7")).toBeNull();
  });

  it("should refuse a job id that is not a number", () => {
    expect(decodeCallbackData("approve:seven")).toBeNull();
  });

  it("should refuse a job id with a decimal point, which no row has", () => {
    expect(decodeCallbackData("approve:7.5")).toBeNull();
  });

  it("should read a payload Telegram handed back with extra parts as its first two", () => {
    expect(decodeCallbackData("approve:7:extra")).toEqual({ action: "approve", jobId: 7 });
  });

  it("should accept a zero job id rather than mistake it for a missing one", () => {
    expect(decodeCallbackData("approve:0")).toEqual({ action: "approve", jobId: 0 });
  });
});
