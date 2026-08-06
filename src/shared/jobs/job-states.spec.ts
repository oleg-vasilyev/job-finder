import { describe, expect, it } from "vitest";
import { asJobStatus, JobSource, JobStatus } from "#shared/jobs/job-states.ts";


describe("asJobStatus()", () => {
  it("should hand back a status the app writes", () => {
    expect(asJobStatus("on_board")).toBe(JobStatus.OnBoard);
  });

  it("should hand back every status in the table unchanged", () => {
    for (const status of Object.values(JobStatus)) {
      expect(asJobStatus(status)).toBe(status);
    }
  });

  it("should read a status no version of this app writes as a new job", () => {
    expect(asJobStatus("board")).toBe(JobStatus.New);
  });

  it("should read an empty status as a new job", () => {
    expect(asJobStatus("")).toBe(JobStatus.New);
  });
});

describe("the tables themselves", () => {
  it("should spell each status once, so a rename cannot half-happen", () => {
    expect(new Set(Object.values(JobStatus)).size).toBe(Object.values(JobStatus).length);
  });

  it("should spell each source once", () => {
    expect(new Set(Object.values(JobSource)).size).toBe(Object.values(JobSource).length);
  });
});
