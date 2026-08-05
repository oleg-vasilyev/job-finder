import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";


const env = new EnvStub();

const existsSyncSpy = vi.fn();
const readFileSyncSpy = vi.fn();
const writeFileSyncSpy = vi.fn();

vi.mock("node:fs", () => ({
  existsSync: (path: string) => existsSyncSpy(path),
  readFileSync: (path: string, encoding: string) => readFileSyncSpy(path, encoding),
  writeFileSync: (path: string, data: string, encoding: string) =>
    writeFileSyncSpy(path, data, encoding),
}));

vi.mock("#shared/config/env.ts", () => env.module);

const { readEnvValues, writeEnvValues } = await import("#setup/io/env-file.ts");

const written = (): string => writeFileSyncSpy.mock.calls[0]?.[1] as string;

describe("readEnvValues()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    existsSyncSpy.mockReturnValue(true);
    readFileSyncSpy.mockReturnValue("");
  });

  it("should read the .env beside the project", () => {
    readEnvValues();

    expect(readFileSyncSpy.mock.calls[0]?.[0]).toMatch(/project[\\/]\.env$/);
  });

  it("should read it as text", () => {
    readEnvValues();

    expect(readFileSyncSpy.mock.calls[0]?.[1]).toBe("utf8");
  });

  it("should read a key and its value", () => {
    readFileSyncSpy.mockReturnValue("TELEGRAM_BOT_TOKEN=123:AAE");

    expect(readEnvValues()).toEqual({ TELEGRAM_BOT_TOKEN: "123:AAE" });
  });

  it("should read every key in the file", () => {
    readFileSyncSpy.mockReturnValue("A=1\nB=2");

    expect(readEnvValues()).toEqual({ A: "1", B: "2" });
  });

  it("should read a file written with Windows line endings", () => {
    readFileSyncSpy.mockReturnValue("A=1\r\nB=2");

    expect(readEnvValues()).toEqual({ A: "1", B: "2" });
  });

  it("should keep a value that itself contains an equals sign", () => {
    readFileSyncSpy.mockReturnValue("KEY=a=b=c");

    expect(readEnvValues()["KEY"]).toBe("a=b=c");
  });

  it("should trim the spaces around a key and its value", () => {
    readFileSyncSpy.mockReturnValue("  A  =  1  ");

    expect(readEnvValues()).toEqual({ A: "1" });
  });

  it("should skip a commented-out line", () => {
    readFileSyncSpy.mockReturnValue("# A=1\nB=2");

    expect(readEnvValues()).toEqual({ B: "2" });
  });

  it("should skip a comment written with leading spaces", () => {
    readFileSyncSpy.mockReturnValue("   # A=1\nB=2");

    expect(readEnvValues()).toEqual({ B: "2" });
  });

  it("should skip a line that is not a setting at all", () => {
    readFileSyncSpy.mockReturnValue("just a note\nB=2");

    expect(readEnvValues()).toEqual({ B: "2" });
  });

  it("should read an empty value as empty rather than skip the key", () => {
    readFileSyncSpy.mockReturnValue("A=");

    expect(readEnvValues()).toEqual({ A: "" });
  });

  it("should hand back nothing when there is no .env yet", () => {
    existsSyncSpy.mockReturnValue(false);

    expect(readEnvValues()).toEqual({});
  });

  it("should not read a file it has been told is absent", () => {
    existsSyncSpy.mockReturnValue(false);

    readEnvValues();

    expect(readFileSyncSpy).not.toHaveBeenCalled();
  });
});

describe("writeEnvValues()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    existsSyncSpy.mockReturnValue(true);
    readFileSyncSpy.mockReturnValue("");
  });

  it("should replace a key the file already carries", () => {
    readFileSyncSpy.mockReturnValue("A=old\nB=2");

    writeEnvValues({ A: "new" });

    expect(written()).toBe("A=new\nB=2");
  });

  it("should append a key the file does not mention", () => {
    readFileSyncSpy.mockReturnValue("A=1");

    writeEnvValues({ B: "2" });

    expect(written()).toBe("A=1\nB=2");
  });

  it("should keep the user's comments and their order", () => {
    readFileSyncSpy.mockReturnValue("# my notes\nA=old\n\n# more\nB=2");

    writeEnvValues({ A: "new" });

    expect(written()).toBe("# my notes\nA=new\n\n# more\nB=2");
  });

  it("should write several keys in one pass", () => {
    readFileSyncSpy.mockReturnValue("A=1");

    writeEnvValues({ B: "2", C: "3" });

    expect(written()).toBe("A=1\nB=2\nC=3");
  });

  it("should match a key written with leading spaces", () => {
    readFileSyncSpy.mockReturnValue("  A=old");

    writeEnvValues({ A: "new" });

    expect(written()).toBe("A=new");
  });

  it("should not mistake a key that merely starts the same", () => {
    readFileSyncSpy.mockReturnValue("TRELLO_TOKEN=t\nTRELLO_TOKEN_OLD=x");

    writeEnvValues({ TRELLO_TOKEN: "new" });

    expect(written()).toBe("TRELLO_TOKEN=new\nTRELLO_TOKEN_OLD=x");
  });

  it("should blank a key rather than delete it, so the next run asks again", () => {
    readFileSyncSpy.mockReturnValue("A=old");

    writeEnvValues({ A: "" });

    expect(written()).toBe("A=");
  });

  it("should start a file that does not exist yet", () => {
    existsSyncSpy.mockReturnValue(false);

    writeEnvValues({ A: "1" });

    expect(written()).toBe("A=1");
  });

  it("should write to the .env beside the project", () => {
    writeEnvValues({ A: "1" });

    expect(writeFileSyncSpy.mock.calls[0]?.[0]).toMatch(/project[\\/]\.env$/);
  });

  it("should write it as text", () => {
    writeEnvValues({ A: "1" });

    expect(writeFileSyncSpy.mock.calls[0]?.[2]).toBe("utf8");
  });

  it("should read the file back as text before rewriting it", () => {
    writeEnvValues({ A: "1" });

    expect(readFileSyncSpy.mock.calls[0]?.[1]).toBe("utf8");
  });
});
