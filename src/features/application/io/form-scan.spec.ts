import { beforeEach, describe, expect, it, vi } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { ClaudeCliStub } from "#shared/claude-cli/claude-cli.stub.ts";
import { JsonReplyStub } from "#shared/claude-cli/json-reply.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { ProfileFileStub } from "#shared/config/profile-file.stub.ts";
import { copy } from "#application/copy.en.ts";
import type { FormScanOutcome } from "#application/render/form-scan-comment.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const ERROR_TRUNC = 120;

const claude = new ClaudeCliStub();
const jsonReply = new JsonReplyStub();
const configuration = new ConfigInstanceStub();
const profile = new ProfileFileStub();

const scannableFormUrlSpy = vi.fn();
const extractFormFieldsSpy = vi.fn();
const buildFormAnswersPromptSpy = vi.fn();
const formScanCommentSpy = vi.fn();
const postCardCommentSpy = vi.fn();
const cardCarriesCommentSpy = vi.fn();

vi.mock("#shared/claude-cli/claude-cli.ts", () => claude.module);

vi.mock("#shared/claude-cli/json-reply.ts", () => jsonReply.module);

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/config/profile-file.ts", () => profile.module);

vi.mock("#application/domain/scannable-form-url.ts", () => ({
  scannableFormUrl: (url: string) => scannableFormUrlSpy(url),
}));

vi.mock("#application/io/form-fields-scan.ts", () => ({
  extractFormFields: (formUrl: string) => extractFormFieldsSpy(formUrl),
}));

vi.mock("#application/render/form-answers-prompt.ts", () => ({
  buildFormAnswersPrompt: (profileText: string, job: unknown, fields: unknown) =>
    buildFormAnswersPromptSpy(profileText, job, fields),
}));

vi.mock("#application/render/form-scan-comment.ts", () => ({
  formScanComment: (outcome: unknown) => formScanCommentSpy(outcome),
}));

vi.mock("#application/io/card-comment.ts", () => ({
  postCardComment: (cardId: string, text: string) => postCardCommentSpy(cardId, text),
  cardCarriesComment: (cardId: string, prefix: string) => cardCarriesCommentSpy(cardId, prefix),
}));

const { scanAndCommentForm } = await import("#application/io/form-scan.ts");

const job = (fields: Partial<JobRecord> = {}): JobRecord => ({
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi, Georgia",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "",
  salary: "",
  tags: "",
  posted_at: null,
  found_at: "2026-08-01",
  status: JobStatus.OnBoard,
  score: 82,
  score_json: null,
  trello_card_id: "card-1",
  package_dir: null,
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

const field = { label: "Full name", type: "text", required: true };

const outcomeRendered = (): FormScanOutcome =>
  formScanCommentSpy.mock.calls[0]?.[0] as FormScanOutcome;

describe("scanAndCommentForm()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configuration.config.llm.packageModel = "opus";
    profile.requireProfileTextSpy.mockReturnValue("the profile");
    cardCarriesCommentSpy.mockResolvedValue(false);
    scannableFormUrlSpy.mockReturnValue("https://acme.io/apply");
    extractFormFieldsSpy.mockResolvedValue([field]);
    claude.askClaudeSpy.mockReturnValue("[]");
    jsonReply.parseJsonReplySpy.mockReturnValue([{ label: "Full name", answer: "Alex Doe" }]);
    buildFormAnswersPromptSpy.mockReturnValue("the prompt");
    formScanCommentSpy.mockReturnValue("the comment");
    postCardCommentSpy.mockResolvedValue(undefined);
  });

  it("should say nothing about a job that has no card to say it on", async () => {
    await scanAndCommentForm(job({ trello_card_id: null }));

    expect(postCardCommentSpy).not.toHaveBeenCalled();
  });

  it("should not open a browser for a job that has no card", async () => {
    await scanAndCommentForm(job({ trello_card_id: null }));

    expect(extractFormFieldsSpy).not.toHaveBeenCalled();
  });

  it("should comment on the job's own card", async () => {
    await scanAndCommentForm(job());

    expect(postCardCommentSpy).toHaveBeenCalledWith("card-1", "the comment");
  });

  it("should ask whether the card already carries its answers", async () => {
    await scanAndCommentForm(job());

    expect(cardCarriesCommentSpy).toHaveBeenCalledWith("card-1", copy.formCommentPrefix);
  });

  it("should say nothing twice when the card already carries its answers", async () => {
    cardCarriesCommentSpy.mockResolvedValue(true);

    await scanAndCommentForm(job());

    expect(postCardCommentSpy).not.toHaveBeenCalled();
  });

  it("should not open a browser again for a card it has already answered", async () => {
    cardCarriesCommentSpy.mockResolvedValue(true);

    await scanAndCommentForm(job());

    expect(extractFormFieldsSpy).not.toHaveBeenCalled();
  });

  it("should not spend a model call again for a card it has already answered", async () => {
    cardCarriesCommentSpy.mockResolvedValue(true);

    await scanAndCommentForm(job());

    expect(claude.askClaudeSpy).not.toHaveBeenCalled();
  });

  it("should ask whether the posting's URL leads to a form it can read", async () => {
    await scanAndCommentForm(job());

    expect(scannableFormUrlSpy).toHaveBeenCalledWith(
      "https://boards.greenhouse.io/acme/jobs/4055"
    );
  });

  it("should report the posting, not the form, when there is no form to scan", async () => {
    scannableFormUrlSpy.mockReturnValue(null);

    await scanAndCommentForm(job());

    expect(outcomeRendered()).toEqual({
      kind: "not-scannable",
      url: "https://boards.greenhouse.io/acme/jobs/4055",
    });
  });

  it("should not open a browser when there is no form to scan", async () => {
    scannableFormUrlSpy.mockReturnValue(null);

    await scanAndCommentForm(job());

    expect(extractFormFieldsSpy).not.toHaveBeenCalled();
  });

  it("should scan the form URL the domain resolved, not the posting", async () => {
    await scanAndCommentForm(job());

    expect(extractFormFieldsSpy).toHaveBeenCalledWith("https://acme.io/apply");
  });

  it("should report an empty form as one it could not read", async () => {
    extractFormFieldsSpy.mockResolvedValue([]);

    await scanAndCommentForm(job());

    expect(outcomeRendered()).toEqual({ kind: "no-fields", formUrl: "https://acme.io/apply" });
  });

  it("should not spend a model call on a form with no fields", async () => {
    extractFormFieldsSpy.mockResolvedValue([]);

    await scanAndCommentForm(job());

    expect(claude.askClaudeSpy).not.toHaveBeenCalled();
  });

  it("should build the prompt from the profile, the job and the fields it read", async () => {
    await scanAndCommentForm(job());

    expect(buildFormAnswersPromptSpy).toHaveBeenCalledWith("the profile", job(), [field]);
  });

  it("should send the built prompt to the model", async () => {
    await scanAndCommentForm(job());

    expect(claude.promptGiven()).toBe("the prompt");
  });

  it("should answer the form with the packaging model, not the cheaper scorer", async () => {
    await scanAndCommentForm(job());

    expect(claude.modelGiven()).toBe("opus");
  });

  it("should parse the model's reply rather than read it directly", async () => {
    claude.askClaudeSpy.mockReturnValue("```json\n[]\n```");

    await scanAndCommentForm(job());

    expect(jsonReply.parseJsonReplySpy).toHaveBeenCalledWith("```json\n[]\n```");
  });

  it("should report the answers it drafted", async () => {
    await scanAndCommentForm(job());

    expect(outcomeRendered()).toEqual({
      kind: "answered",
      fieldCount: 1,
      answers: [{ label: "Full name", answer: "Alex Doe" }],
    });
  });

  it("should count the fields it found, not the answers the model returned", async () => {
    extractFormFieldsSpy.mockResolvedValue([field, field, field]);
    jsonReply.parseJsonReplySpy.mockReturnValue([{ label: "Full name", answer: "Alex Doe" }]);

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { fieldCount: number }).fieldCount).toBe(3);
  });

  it("should report a reply that is not a list as a failed scan, not crash the comment", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue({ label: "Full name", answer: "Alex Doe" });

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { kind: string }).kind).toBe("failed");
  });

  it("should say how many fields went unanswered when the reply was unusable", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue("I could not read that form.");

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { reason: string }).reason).toBe(
      "no usable answers came back for 1 fields"
    );
  });

  it("should still comment on the card when the reply was unusable", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue(null);

    await scanAndCommentForm(job());

    expect(postCardCommentSpy).toHaveBeenCalled();
  });

  it("should drop an answer with no label rather than pass it to the comment", async () => {
    jsonReply.parseJsonReplySpy.mockReturnValue([
      { answer: "no label" },
      { label: "Email", answer: "a@b.c" },
    ]);

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { answers: unknown[] }).answers).toEqual([
      { label: "Email", answer: "a@b.c" },
    ]);
  });

  it("should report a browser failure as a failed scan rather than throw", async () => {
    extractFormFieldsSpy.mockRejectedValue(new Error("Timeout 45000ms exceeded"));

    await scanAndCommentForm(job());

    expect(outcomeRendered()).toEqual({
      kind: "failed",
      formUrl: "https://acme.io/apply",
      reason: "Timeout 45000ms exceeded",
    });
  });

  it("should report a model failure as a failed scan too", async () => {
    claude.askClaudeSpy.mockImplementation(() => {
      throw new Error("claude is down");
    });

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { reason: string }).reason).toBe("claude is down");
  });

  it("should still comment when the scan failed, so the card is not left silent", async () => {
    extractFormFieldsSpy.mockRejectedValue(new Error("Timeout"));

    await scanAndCommentForm(job());

    expect(postCardCommentSpy).toHaveBeenCalledWith("card-1", "the comment");
  });

  it("should cut a runaway failure message", async () => {
    extractFormFieldsSpy.mockRejectedValue(new Error("e".repeat(500)));

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { reason: string }).reason).toHaveLength(ERROR_TRUNC);
  });

  it("should keep a short failure message whole", async () => {
    extractFormFieldsSpy.mockRejectedValue(new Error("Timeout"));

    await scanAndCommentForm(job());

    expect((outcomeRendered() as { reason: string }).reason).toBe("Timeout");
  });
});
