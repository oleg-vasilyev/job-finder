import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";


const COMMENT_CHARS = 15000;

const trello = new TrelloClientStub();

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

const { postCardComment } = await import("#application/io/card-comment.ts");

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
