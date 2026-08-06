import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import { copy } from "#application/copy.en.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const trello = new TrelloClientStub();

const readdirSyncSpy = vi.fn();
const readFileSyncSpy = vi.fn();
const packageCommentSpy = vi.fn();
const postCardCommentSpy = vi.fn();

vi.mock("node:fs", () => ({
  readdirSync: (path: string) => readdirSyncSpy(path),
  readFileSync: (path: string, encoding: string) => readFileSyncSpy(path, encoding),
}));

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#application/render/package-comment.ts", () => ({
  packageComment: (tailoring: unknown) => packageCommentSpy(tailoring),
}));

vi.mock("#application/io/card-comment.ts", () => ({
  postCardComment: (cardId: string, text: string) => postCardCommentSpy(cardId, text),
}));

const { attachPackageToCard } = await import("#application/io/card-attachment.ts");

const job = (fields: Partial<JobRecord> = {}): JobRecord => ({
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "",
  salary: "",
  tags: "",
  posted_at: null,
  found_at: "2026-08-01",
  status: "board",
  score: 82,
  score_json: null,
  trello_card_id: "card-1",
  package_dir: "/packages/7-acme",
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

const answerWith = (byPath: Record<string, unknown>): void => {
  trello.trelloSpy.mockImplementation((path: string) =>
    Promise.resolve(byPath[path] ?? {})
  );
};

const botComment = { id: "a1", type: "commentCard", data: { text: `${copy.packageCommentPrefix} x` } };

describe("attachPackageToCard()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    readdirSyncSpy.mockReturnValue(["cv.html", "alex_CV_acme.pdf"]);
    readFileSyncSpy.mockReturnValue('{"cover_letter":"Dear Acme,"}');
    packageCommentSpy.mockReturnValue("the comment");
    postCardCommentSpy.mockResolvedValue(undefined);
    trello.listIdByNameSpy.mockResolvedValue("list-ready");
    answerWith({
      "/cards/card-1/attachments": [],
      "/cards/card-1/actions": [],
    });
  });

  it("should do nothing for a job with no card", async () => {
    await attachPackageToCard(job({ trello_card_id: null }));

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should do nothing for a job with no package on disk", async () => {
    await attachPackageToCard(job({ package_dir: null }));

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should read the saved reply out of the package folder", async () => {
    await attachPackageToCard(job());

    expect(readFileSyncSpy.mock.calls[0]?.[0]).toMatch(/7-acme[\\/]tailoring\.json$/);
  });

  it("should build the comment from the saved reply, not from a fresh model call", async () => {
    await attachPackageToCard(job());

    expect(packageCommentSpy).toHaveBeenCalledWith({
      language: "en",
      headline: "",
      summary: "",
      skills: {},
      experience: [],
      cover_letter: "Dear Acme,",
      form_answers: {},
    });
  });

  it("should refuse a package folder with no PDF in it", async () => {
    readdirSyncSpy.mockReturnValue(["cv.html"]);

    await expect(attachPackageToCard(job())).rejects.toThrow("no PDF in /packages/7-acme");
  });

  it("should refuse before touching the card, so a half-attached card is impossible", async () => {
    readdirSyncSpy.mockReturnValue(["cv.html"]);

    await expect(attachPackageToCard(job())).rejects.toThrow();
    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should attach the PDF it found", async () => {
    await attachPackageToCard(job());

    expect(trello.trelloAttachFileSpy.mock.calls[0]?.[1]).toMatch(/7-acme[\\/]alex_CV_acme\.pdf$/);
  });

  it("should attach it as a PDF, so Trello previews it", async () => {
    await attachPackageToCard(job());

    expect(trello.trelloAttachFileSpy.mock.calls[0]?.[2]).toBe("application/pdf");
  });

  it("should delete a PDF already on the card, so a re-attach does not leave two", async () => {
    answerWith({
      "/cards/card-1/attachments": [{ id: "att-1", name: "old_CV.pdf" }],
      "/cards/card-1/actions": [],
    });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).toContain("/cards/card-1/attachments/att-1");
  });

  it("should delete the old PDF rather than read or replace it", async () => {
    answerWith({
      "/cards/card-1/attachments": [{ id: "att-1", name: "old_CV.pdf" }],
      "/cards/card-1/actions": [],
    });

    await attachPackageToCard(job());

    expect(
      trello.trelloSpy.mock.calls.find(([path]) => path === "/cards/card-1/attachments/att-1")?.[1]
    ).toBe("DELETE");
  });

  it("should leave an attachment that is not a PDF alone", async () => {
    answerWith({
      "/cards/card-1/attachments": [{ id: "att-1", name: "notes.txt" }],
      "/cards/card-1/actions": [],
    });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).not.toContain("/cards/card-1/attachments/att-1");
  });

  it("should delete every PDF already on the card, not only the first", async () => {
    answerWith({
      "/cards/card-1/attachments": [
        { id: "att-1", name: "a.pdf" },
        { id: "att-2", name: "b.pdf" },
      ],
      "/cards/card-1/actions": [],
    });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).toEqual(
      expect.arrayContaining([
        "/cards/card-1/attachments/att-1",
        "/cards/card-1/attachments/att-2",
      ])
    );
  });

  it("should post the rendered comment on the card", async () => {
    await attachPackageToCard(job());

    expect(postCardCommentSpy).toHaveBeenCalledWith("card-1", "the comment");
  });

  it("should delete its own earlier comment, so a re-attach does not leave two", async () => {
    answerWith({ "/cards/card-1/attachments": [], "/cards/card-1/actions": [botComment] });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).toContain("/actions/a1");
  });

  it("should delete its earlier comment rather than edit it", async () => {
    answerWith({ "/cards/card-1/attachments": [], "/cards/card-1/actions": [botComment] });

    await attachPackageToCard(job());

    expect(trello.trelloSpy.mock.calls.find(([path]) => path === "/actions/a1")?.[1]).toBe(
      "DELETE"
    );
  });

  it("should survive a comment action Trello sent with no text on it", async () => {
    answerWith({
      "/cards/card-1/attachments": [],
      "/cards/card-1/actions": [{ id: "a5", type: "commentCard", data: {} }],
    });

    await expect(attachPackageToCard(job())).resolves.toBeUndefined();
  });

  it("should leave a human's comment alone", async () => {
    answerWith({
      "/cards/card-1/attachments": [],
      "/cards/card-1/actions": [{ id: "a2", type: "commentCard", data: { text: "looks good" } }],
    });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).not.toContain("/actions/a2");
  });

  it("should leave an action that is not a comment alone", async () => {
    answerWith({
      "/cards/card-1/attachments": [],
      "/cards/card-1/actions": [
        { id: "a3", type: "updateCard", data: { text: copy.packageCommentPrefix } },
      ],
    });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).not.toContain("/actions/a3");
  });

  it("should leave a comment that only mentions the prefix later in its text", async () => {
    answerWith({
      "/cards/card-1/attachments": [],
      "/cards/card-1/actions": [
        { id: "a4", type: "commentCard", data: { text: `see ${copy.packageCommentPrefix}` } },
      ],
    });

    await attachPackageToCard(job());

    expect(trello.pathsCalled()).not.toContain("/actions/a4");
  });

  it("should move the card into the approval column", async () => {
    await attachPackageToCard(job());

    expect(trello.listIdByNameSpy).toHaveBeenCalledWith(COLUMNS.readyToApprove);
  });

  it("should move the card to the list id it looked up", async () => {
    await attachPackageToCard(job());

    expect(trello.trelloSpy.mock.calls.find(([path]) => path === "/cards/card-1")?.[2]).toEqual({
      idList: "list-ready",
    });
  });

  it("should move the card with a PUT", async () => {
    await attachPackageToCard(job());

    expect(trello.trelloSpy.mock.calls.find(([path]) => path === "/cards/card-1")?.[1]).toBe("PUT");
  });
});
