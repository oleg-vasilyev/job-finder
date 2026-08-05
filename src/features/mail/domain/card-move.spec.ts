import { describe, expect, it } from "vitest";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { cardMoveFor } from "#mail/domain/card-move.ts";


describe("cardMoveFor()", () => {
  it("should move an interview invite into the interview column", () => {
    expect(cardMoveFor("interview")?.column).toBe(COLUMNS.interview);
  });

  it("should mark an interviewing application as such", () => {
    expect(cardMoveFor("interview")?.status).toBe("interview");
  });

  it("should move a rejection into the archive column", () => {
    expect(cardMoveFor("rejection")?.column).toBe(COLUMNS.rejected);
  });

  it("should mark a rejected application as such", () => {
    expect(cardMoveFor("rejection")?.status).toBe("rejected");
  });

  it("should move nothing for a recruiter reaching out — there is no application yet", () => {
    expect(cardMoveFor("recruiter_outreach")).toBeNull();
  });

  it("should move nothing for a job digest", () => {
    expect(cardMoveFor("job_alert")).toBeNull();
  });

  it("should move nothing for a newsletter", () => {
    expect(cardMoveFor("other")).toBeNull();
  });

  it("should send an interview and a rejection to different columns", () => {
    expect(cardMoveFor("interview")?.column).not.toBe(cardMoveFor("rejection")?.column);
  });
});
