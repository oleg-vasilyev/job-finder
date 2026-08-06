import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";


const COMMENT_CHARS = 15000;

const trello = new TrelloClientStub();

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

const { cardCarriesComment, deleteCardComments, postCardComment } = await import(
  "#application/io/card-comment.ts"
);

const PREFIX = "**Form answers**";

const actionsAre = (actions: unknown[]): void => {
  trello.trelloSpy.mockImplementation((path: string) =>
    Promise.resolve(path === "/cards/card-1/actions" ? actions : {})
  );
};

const comment = (id: string, text: string): unknown => ({
  id,
  type: "commentCard",
  data: { text },
});

const textPosted = (): string => {
  const [, , body] = trello.trelloSpy.mock.calls[0] ?? [];

  return (body as { text: string }).text;
};

describe("postCardComment()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should post to the comments endpoint of the card it was given", async () => {
    await postCardComment("card-1", "hello");

    expect(trello.trelloSpy.mock.calls[0]?.[0]).toBe("/cards/card-1/actions/comments");
  });

  it("should post rather than read", async () => {
    await postCardComment("card-1", "hello");

    expect(trello.trelloSpy.mock.calls[0]?.[1]).toBe("POST");
  });

  it("should send the comment as the text", async () => {
    await postCardComment("card-1", "hello");

    expect(textPosted()).toBe("hello");
  });

  it("should cut a comment Trello would refuse", async () => {
    await postCardComment("card-1", "x".repeat(20000));

    expect(textPosted()).toHaveLength(COMMENT_CHARS);
  });

  it("should keep a comment that ends exactly on the cap whole", async () => {
    await postCardComment("card-1", "y".repeat(COMMENT_CHARS));

    expect(textPosted()).toBe("y".repeat(COMMENT_CHARS));
  });

  it("should post an empty comment rather than skip it, since the caller decided to", async () => {
    await postCardComment("card-1", "");

    expect(textPosted()).toBe("");
  });
});

describe("cardCarriesComment()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should read the card's own actions", async () => {
    actionsAre([]);

    await cardCarriesComment("card-1", PREFIX);

    expect(trello.pathsCalled()).toEqual(["/cards/card-1/actions"]);
  });

  it("should recognise a comment of its own that is already there", async () => {
    actionsAre([comment("a1", `${PREFIX} (3 fields)`)]);

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(true);
  });

  it("should report nothing for a card with no comments at all", async () => {
    actionsAre([]);

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(false);
  });

  it("should not mistake a human's comment for its own", async () => {
    actionsAre([comment("a2", "looks good")]);

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(false);
  });

  it("should not mistake a comment that mentions the prefix later in its text", async () => {
    actionsAre([comment("a4", `see ${PREFIX}`)]);

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(false);
  });

  it("should ignore an action that is not a comment", async () => {
    actionsAre([{ id: "a3", type: "updateCard", data: { text: PREFIX } }]);

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(false);
  });

  it("should survive a comment Trello sent with no text on it", async () => {
    actionsAre([{ id: "a5", type: "commentCard", data: {} }]);

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(false);
  });

  it("should survive an answer that is not a list of actions", async () => {
    trello.trelloSpy.mockResolvedValue({ message: "unauthorized" });

    expect(await cardCarriesComment("card-1", PREFIX)).toBe(false);
  });
});

describe("deleteCardComments()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete a comment of its own", async () => {
    actionsAre([comment("a1", `${PREFIX} x`)]);

    await deleteCardComments("card-1", PREFIX);

    expect(trello.pathsCalled()).toContain("/actions/a1");
  });

  it("should delete it rather than edit it", async () => {
    actionsAre([comment("a1", `${PREFIX} x`)]);

    await deleteCardComments("card-1", PREFIX);

    expect(trello.trelloSpy.mock.calls.find(([path]) => path === "/actions/a1")?.[1]).toBe("DELETE");
  });

  it("should delete every one of its own, not only the first", async () => {
    actionsAre([comment("a1", `${PREFIX} x`), comment("a2", `${PREFIX} y`)]);

    await deleteCardComments("card-1", PREFIX);

    expect(trello.pathsCalled()).toEqual(
      expect.arrayContaining(["/actions/a1", "/actions/a2"])
    );
  });

  it("should leave a human's comment alone", async () => {
    actionsAre([comment("a2", "looks good")]);

    await deleteCardComments("card-1", PREFIX);

    expect(trello.pathsCalled()).not.toContain("/actions/a2");
  });

  it("should leave an action that is not a comment alone", async () => {
    actionsAre([{ id: "a3", type: "updateCard", data: { text: PREFIX } }]);

    await deleteCardComments("card-1", PREFIX);

    expect(trello.pathsCalled()).not.toContain("/actions/a3");
  });

  it("should leave a comment that only mentions the prefix later in its text", async () => {
    actionsAre([comment("a4", `see ${PREFIX}`)]);

    await deleteCardComments("card-1", PREFIX);

    expect(trello.pathsCalled()).not.toContain("/actions/a4");
  });
});
