import { expect, it } from "vitest";
import { describeScenario } from "../harness/describe-scenario.ts";

// The other scenarios seed a job that already carries a `package_dir`, which
// makes `presentForApproval` skip the whole packaging path. This one does not —
// so approving it reaches everything the bot uses to build an application:
//
//   the profile file → Claude → a folder of files → Chrome → a PDF
//   → a multipart upload → an attachment on the card → the approval card
//
// Claude and Chrome are shims on the scratch home's PATH. Nothing else is
// stood in for: the prompt, the files, the upload and the board are real.

describeScenario(
  "a job with no package yet is approved",
  {
    jobs: [
      {
        title: "Senior Frontend Engineer",
        company: "Acme GmbH",
        score: 91,
        summary: "React and TypeScript, and an office in Berlin.",
        column: "Review",
        packaged: false,
      },
    ],
  },
  (world) => {
    const card = (): string => world.seeded()[0]!.cardId;
    const job = (): number => world.seeded()[0]!.jobId;

    it("should start with no package on disk, which is the point of this scenario", () => {
      expect(world.packageFolders()).toEqual([]);
      expect(world.stored(job()).package_dir).toBeNull();
    });

    it("should offer the job for review the same as any other", async () => {
      await world.say("/review");

      expect(world.lastText()).toContain("Senior Frontend Engineer");
    });

    it("should say it is preparing before it says the package is ready", async () => {
      await world.tap("✅ Approve");

      const said = (what: string): number => world.texts().findIndex((text) => text.includes(what));

      expect(said("Preparing the package")).toBeGreaterThan(-1);
      expect(said("Preparing the package")).toBeLessThan(said("Ready to approve: ["));
    });

    it("should have asked Claude exactly once, for the package", () => {
      expect(world.claudePrompts()).toHaveLength(1);
      expect(world.claudePrompts()[0]).toContain("job-application package");
    });

    it("should put the job in the prompt, so the letter can be about this job", () => {
      expect(world.claudePrompts()[0]).toContain("Acme GmbH");
      expect(world.claudePrompts()[0]).toContain("Senior Frontend Engineer");
    });

    it("should put the profile in the prompt, which is the only place facts may come from", () => {
      expect(world.claudePrompts()[0]).toContain("Jane Nova");
      expect(world.claudePrompts()[0]).toContain("Nova Systems");
    });

    it("should have rendered the CV it wrote, not some other page", () => {
      expect(world.chromeRenders()).toHaveLength(1);
      expect(world.chromeRenders()[0]).toMatch(/cv\.html$/);
    });

    it("should name the package folder after the job and the company", () => {
      expect(world.packageFolders()).toEqual([`${String(job())}-acme-gmbh`]);
    });

    it("should write everything an application is made of", () => {
      expect(world.packagedFiles()).toEqual([
        "cover_letter.md",
        "cv.html",
        "form_answers.md",
        "jane-nova_CV_acme-gmbh.pdf",
        "tailoring.json",
      ]);
    });

    it("should write a cover letter addressed to the company that was approved", () => {
      expect(world.packagedFile("cover_letter.md")).toContain("Acme GmbH");
    });

    it("should build the CV page from the profile, not from the job", () => {
      expect(world.packagedFile("cv.html")).toContain("jane.nova@example.com");
    });

    it("should attach the PDF to the card, named so the recruiter can read it", () => {
      expect(world.attachmentsOn(card()).map((file) => file.name)).toEqual([
        "jane-nova_CV_acme-gmbh.pdf",
      ]);
    });

    it("should send the PDF as a file rather than as a form field", () => {
      const attachment = world.attachmentsOn(card())[0]!;

      expect(attachment.field).toBe("file");
      expect(attachment.mimeType).toBe("application/pdf");
    });

    it("should send the bytes that are on disk, not an empty part", () => {
      const attachment = world.attachmentsOn(card())[0]!;

      expect(attachment.head).toContain("%PDF");
      expect(attachment.bytes).toBe(world.packagedBytes("jane-nova_CV_acme-gmbh.pdf"));
    });

    it("should comment the letter and the answers on the card", () => {
      const comments = world.commentsOn(card()).join("\n");

      expect(comments).toContain("**Application package ready**");
      expect(comments).toContain("notice_period");
    });

    it("should say the form could not be scanned rather than say nothing about it", () => {
      const comments = world.commentsOn(card()).join("\n");

      expect(comments).toContain("**Form answers**");
      expect(comments).toContain("No auto-scannable form");
    });

    it("should move the card into Ready to approve", () => {
      expect(world.columnOf(card())).toBe("Ready to approve");
    });

    it("should send the approval card with the score and both buttons", () => {
      expect(world.lastText()).toContain("Ready to approve: [91]");
      expect(world.captionsOn("✅ Applied")).toContain("🚫 Cancel");
    });

    it("should remember where the package went, so nothing rebuilds it", () => {
      expect(world.stored(job()).package_dir).toContain("acme-gmbh");
      expect(world.stored(job()).approval_notified_at).not.toBeNull();
    });
  }
);
