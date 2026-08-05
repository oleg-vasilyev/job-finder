import { beforeEach, describe, expect, it, vi } from "vitest";


const questionSpy = vi.fn();
const closeSpy = vi.fn();
const onceSpy = vi.fn();
const writeSpy = vi.fn();

vi.mock("node:events", () => ({ once: (target: unknown, event: string) => onceSpy(target, event) }));

const createInterfaceSpy = vi.fn();

vi.mock("node:readline/promises", () => ({
  createInterface: (options: unknown) => {
    createInterfaceSpy(options);

    return { question: (prompt: string) => questionSpy(prompt), close: () => closeSpy() };
  },
}));

const { ask, confirm, say, sayAll } = await import("#setup/io/console.ts");

const linesWritten = (): string[] => writeSpy.mock.calls.map(([line]) => line as string);

describe("say()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(process.stdout, "write").mockImplementation(((line: string) => {
      writeSpy(line);

      return true;
    }) as typeof process.stdout.write);
  });

  it("should write the line and end it", () => {
    say("hello");

    expect(linesWritten()).toEqual(["hello\n"]);
  });

  it("should write a blank line when given nothing", () => {
    say();

    expect(linesWritten()).toEqual(["\n"]);
  });

  it("should not go through the logger, since this is a user interface", () => {
    say("hello");

    expect(process.stdout.write).toHaveBeenCalledTimes(1);
  });
});

describe("sayAll()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(process.stdout, "write").mockImplementation(((line: string) => {
      writeSpy(line);

      return true;
    }) as typeof process.stdout.write);
  });

  it("should write every line, in order", () => {
    sayAll(["one", "two"]);

    expect(linesWritten()).toEqual(["one\n", "two\n"]);
  });

  it("should write nothing for an empty list", () => {
    sayAll([]);

    expect(linesWritten()).toEqual([]);
  });
});

describe("ask()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    questionSpy.mockResolvedValue("an answer");
    onceSpy.mockReturnValue(new Promise(() => undefined));
  });

  it("should put a space after the question, so the cursor is not against it", async () => {
    await ask("  Paste the token:");

    expect(questionSpy).toHaveBeenCalledWith("  Paste the token: ");
  });

  it("should hand back the answer", async () => {
    expect(await ask("Name:")).toBe("an answer");
  });

  it("should trim what was typed", async () => {
    questionSpy.mockResolvedValue("  spaced  ");

    expect(await ask("Name:")).toBe("spaced");
  });

  it("should close the terminal it opened", async () => {
    await ask("Name:");

    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("should treat a closed input as an empty answer rather than hang", async () => {
    questionSpy.mockReturnValue(new Promise(() => undefined));
    onceSpy.mockResolvedValue([]);

    expect(await ask("Name:")).toBe("");
  });

  it("should close the terminal even when the question failed", async () => {
    questionSpy.mockRejectedValue(new Error("stdin is gone"));

    await expect(ask("Name:")).rejects.toThrow("stdin is gone");
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("should watch for the input closing", async () => {
    await ask("Name:");

    expect(onceSpy.mock.calls[0]?.[1]).toBe("close");
  });

  it("should read the terminal and write back to it", async () => {
    await ask("Name:");

    expect(createInterfaceSpy).toHaveBeenCalledWith({
      input: process.stdin,
      output: process.stdout,
    });
  });
});

describe("confirm()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    onceSpy.mockReturnValue(new Promise(() => undefined));
  });

  it("should offer the two answers in the prompt", async () => {
    questionSpy.mockResolvedValue("y");

    await confirm("Set that up now?");

    expect(questionSpy).toHaveBeenCalledWith("Set that up now? [y/n] ");
  });

  it("should read y as yes", async () => {
    questionSpy.mockResolvedValue("y");

    expect(await confirm("Really?")).toBe(true);
  });

  it("should read yes as yes", async () => {
    questionSpy.mockResolvedValue("yes");

    expect(await confirm("Really?")).toBe(true);
  });

  it("should not care about the case of the answer", async () => {
    questionSpy.mockResolvedValue("YES");

    expect(await confirm("Really?")).toBe(true);
  });

  it("should read n as no", async () => {
    questionSpy.mockResolvedValue("n");

    expect(await confirm("Really?")).toBe(false);
  });

  it("should read a bare Enter as no, since these questions change things", async () => {
    questionSpy.mockResolvedValue("");

    expect(await confirm("Really?")).toBe(false);
  });

  it("should not read a word merely starting with y as yes", async () => {
    questionSpy.mockResolvedValue("yellow");

    expect(await confirm("Really?")).toBe(false);
  });

  it("should not read a word merely ending in yes as yes", async () => {
    questionSpy.mockResolvedValue("nyes");

    expect(await confirm("Really?")).toBe(false);
  });
});
