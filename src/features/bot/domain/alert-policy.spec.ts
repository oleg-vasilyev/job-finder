import { describe, expect, it } from "vitest";
import { isOutage, isRepeat, isTransient, outageMinutes } from "#bot/domain/alert-policy.ts";


const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

describe("isTransient()", () => {
  it("should call a failed fetch transient", () => {
    expect(isTransient(new Error("fetch failed"))).toBe(true);
  });

  it("should call a DNS failure transient", () => {
    expect(isTransient(new Error("getaddrinfo ENOTFOUND api.telegram.org"))).toBe(true);
  });

  it("should call a refused connection transient", () => {
    expect(isTransient(new Error("connect ECONNREFUSED 127.0.0.1:993"))).toBe(true);
  });

  it("should call a timeout transient", () => {
    expect(isTransient(new Error("The operation was aborted due to timeout"))).toBe(true);
  });

  it("should call a bad gateway transient", () => {
    expect(isTransient(new Error("Trello 502"))).toBe(true);
  });

  it("should not care about the case of the error", () => {
    expect(isTransient(new Error("SOCKET hang up"))).toBe(true);
  });

  it("should call a missing token something the user must fix", () => {
    expect(isTransient(new Error("401 Unauthorized: bot token is invalid"))).toBe(false);
  });

  it("should call a missing Trello list something the user must fix", () => {
    expect(isTransient(new Error('Trello list "Inbox" not found on board'))).toBe(false);
  });

  it("should call a missing profile something the user must fix", () => {
    expect(isTransient(new Error("profile.yaml is missing identity.name"))).toBe(false);
  });

  it("should call an unrecognised failure something the user must fix", () => {
    expect(isTransient(new Error("something odd"))).toBe(false);
  });
});

describe("isRepeat()", () => {
  it("should not call the first alert of its kind a repeat", () => {
    expect(isRepeat(undefined, HOUR)).toBe(false);
  });

  it("should call an alert sent a minute ago a repeat", () => {
    expect(isRepeat(HOUR, HOUR + MINUTE)).toBe(true);
  });

  it("should still call one sent just under six hours ago a repeat", () => {
    expect(isRepeat(0, 6 * HOUR - MINUTE)).toBe(true);
  });

  it("should let one sent exactly six hours ago through", () => {
    expect(isRepeat(0, 6 * HOUR)).toBe(false);
  });

  it("should let one sent a day ago through", () => {
    expect(isRepeat(0, 24 * HOUR)).toBe(false);
  });

  it("should measure from when the alert went out, not from the epoch", () => {
    expect(isRepeat(5 * HOUR, 6 * HOUR)).toBe(true);
  });

  it("should not call an alert sent at this very moment a repeat of nothing", () => {
    expect(isRepeat(undefined, 0)).toBe(false);
  });
});

describe("isOutage()", () => {
  it("should not call a fresh failure an outage", () => {
    expect(isOutage(0, MINUTE)).toBe(false);
  });

  it("should not call forty-four minutes an outage", () => {
    expect(isOutage(0, 44 * MINUTE)).toBe(false);
  });

  it("should call forty-five minutes an outage", () => {
    expect(isOutage(0, 45 * MINUTE)).toBe(true);
  });

  it("should call an hour an outage", () => {
    expect(isOutage(0, HOUR)).toBe(true);
  });

  it("should measure from when it started failing, not from the epoch", () => {
    expect(isOutage(HOUR, HOUR + 10 * MINUTE)).toBe(false);
  });
});

describe("outageMinutes()", () => {
  it("should count the minutes since it started failing", () => {
    expect(outageMinutes(0, 45 * MINUTE)).toBe(45);
  });

  it("should round to the nearest minute", () => {
    expect(outageMinutes(0, 45 * MINUTE + 40000)).toBe(46);
  });

  it("should round down below the halfway mark", () => {
    expect(outageMinutes(0, 45 * MINUTE + 20000)).toBe(45);
  });

  it("should count from the moment given, not from zero", () => {
    expect(outageMinutes(HOUR, HOUR + 50 * MINUTE)).toBe(50);
  });
});
