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
});
