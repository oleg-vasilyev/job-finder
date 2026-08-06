import { describe, expect, it } from "vitest";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";


describe("parseJsonReply()", () => {
  it("should read a bare JSON object", () => {
    expect(parseJsonReply('{"score":80}')).toEqual({ score: 80 });
  });

  it("should read a bare JSON array, which is what scoring returns", () => {
    expect(parseJsonReply('[{"id":1}]')).toEqual([{ id: 1 }]);
  });

  it("should unwrap a fenced block tagged json", () => {
    expect(parseJsonReply('```json\n{"score":80}\n```')).toEqual({ score: 80 });
  });

  it("should unwrap a fenced block with no tag", () => {
    expect(parseJsonReply('```\n{"score":80}\n```')).toEqual({ score: 80 });
  });

  it("should drop the sentence a model writes before the fence", () => {
    expect(parseJsonReply('Here you go:\n```json\n{"score":80}\n```')).toEqual({ score: 80 });
  });

  it("should drop the sentence a model writes after the fence", () => {
    expect(parseJsonReply('```json\n{"score":80}\n```\nHope that helps!')).toEqual({ score: 80 });
  });

  it("should skip prose before bare JSON, since there is no fence to cut at", () => {
    expect(parseJsonReply('Sure. {"score":80}')).toEqual({ score: 80 });
  });

  it("should ignore surrounding whitespace", () => {
    expect(parseJsonReply('\n\n  {"score":80}  \n')).toEqual({ score: 80 });
  });

  it("should keep a string value that itself contains a brace", () => {
    expect(parseJsonReply('{"summary":"uses {braces} oddly"}')).toEqual({
      summary: "uses {braces} oddly",
    });
  });

  it("should cut the prose it quotes, so one bad reply cannot fill the log", () => {
    let message = "";
    try {
      parseJsonReply("n".repeat(1000));
    } catch (failure) {
      message = (failure as Error).message;
    }

    expect(message).toMatch(/n{200}/);
    expect(message).not.toMatch(/n{201}/);
  });

  it("should drop a bracket the model wrote in the prose before the fence", () => {
    expect(parseJsonReply('Scored [1] job:\n```json\n{"score":80}\n```')).toEqual({ score: 80 });
  });

  it("should drop a brace in that prose too", () => {
    expect(parseJsonReply('Using {these} rules:\n```json\n{"score":80}\n```')).toEqual({
      score: 80,
    });
  });

  it("should refuse a reply with no JSON in it at all", () => {
    expect(() => parseJsonReply("I could not do that")).toThrow("no JSON found");
  });

  it("should quote the reply it could not read, so the log says what arrived", () => {
    expect(() => parseJsonReply("I could not do that")).toThrow("I could not do that");
  });

  it("should refuse an empty reply", () => {
    expect(() => parseJsonReply("")).toThrow("no JSON found");
  });

  it("should let a truncated reply fail as broken JSON rather than pass it on", () => {
    expect(() => parseJsonReply('{"score":8')).toThrow();
  });

  it("should drop the sentence a model writes after bare JSON", () => {
    expect(parseJsonReply('{"score":80}\n\nLet me know if you want more.')).toEqual({ score: 80 });
  });

  it("should drop a sentence after a bare array too", () => {
    expect(parseJsonReply('[{"id":1}] — one job scored.')).toEqual([{ id: 1 }]);
  });

  it("should stop at the end of the value, not at the first close brace", () => {
    expect(parseJsonReply('{"a":{"b":1},"c":2} done')).toEqual({ a: { b: 1 }, c: 2 });
  });

  it("should keep a fence a model quoted inside a string value", () => {
    expect(parseJsonReply('{"note":"wrap it in ```json"}')).toEqual({
      note: "wrap it in ```json",
    });
  });

  it("should keep a brace inside a string that carries an escaped quote", () => {
    expect(parseJsonReply('{"note":"a \\" and a }"} trailing')).toEqual({ note: 'a " and a }' });
  });

  it("should keep an escaped backslash from swallowing the quote that follows it", () => {
    expect(parseJsonReply('{"path":"C:\\\\"} trailing')).toEqual({ path: "C:\\" });
  });

  it("should prefer an untagged fence to a brace the prose before it holds", () => {
    expect(parseJsonReply('Using {these} rules:\n```\n{"score":80}\n```')).toEqual({ score: 80 });
  });

  it("should prefer a fence whose tag is followed by spaces", () => {
    expect(parseJsonReply('Using {these} rules:\n```json  \n{"score":80}\n```')).toEqual({
      score: 80,
    });
  });

  it("should prefer a fence whose JSON is spaced out", () => {
    expect(parseJsonReply('Using {these} rules:\n```json\n{"score": 80}\n```')).toEqual({
      score: 80,
    });
  });

  it("should prefer a fence that closes on the same line as its JSON", () => {
    expect(parseJsonReply('Using {these} rules:\n```json\n{"score":80}```')).toEqual({ score: 80 });
  });

  it("should fall back to the whole reply when what is fenced is not JSON", () => {
    expect(parseJsonReply('{"score":80}\n```\nnot json here\n```')).toEqual({ score: 80 });
  });
});
