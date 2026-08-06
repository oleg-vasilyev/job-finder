import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";


const env = new EnvStub();

const existsSyncSpy = vi.fn();
const readFileSyncSpy = vi.fn();
const writeFileSyncSpy = vi.fn();
const homedirSpy = vi.fn();

vi.mock("node:fs", () => ({
  existsSync: (path: string) => existsSyncSpy(path),
  readFileSync: (path: string, encoding: string) => readFileSyncSpy(path, encoding),
  writeFileSync: (path: string, data: string, encoding: string) =>
    writeFileSyncSpy(path, data, encoding),
}));

vi.mock("node:os", () => ({ homedir: () => homedirSpy() }));

vi.mock("#shared/config/env.ts", () => env.module);

const { findChrome, writeChromePath } = await import("#setup/io/chrome.ts");

const onPlatform = (platform: string): void => {
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
};

const realPlatform = process.platform;

const written = (): string => writeFileSyncSpy.mock.calls[0]?.[1] as string;

describe("findChrome()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    existsSyncSpy.mockReturnValue(false);
    homedirSpy.mockReturnValue("/Users/someone");
  });

  afterEach(() => {
    onPlatform(realPlatform);
  });

  it("should find Chrome where Windows installs it", () => {
    onPlatform("win32");
    existsSyncSpy.mockReturnValue(true);

    expect(findChrome()).toMatch(/Google[\\/]Chrome[\\/]Application[\\/]chrome\.exe$/);
  });

  it("should try the 32-bit location when the first one is empty", () => {
    onPlatform("win32");
    existsSyncSpy.mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(findChrome()).toContain("x86");
  });

  it("should look where the machine says Program Files is", () => {
    onPlatform("win32");
    vi.stubEnv("ProgramFiles", "E:\\Apps");

    findChrome();

    expect(existsSyncSpy.mock.calls[0]?.[0]).toMatch(/Apps[\\/]Google/);
  });

  it("should fall back to the usual Program Files when the machine does not say", () => {
    onPlatform("win32");
    vi.stubEnv("ProgramFiles", undefined);

    findChrome();

    expect(existsSyncSpy.mock.calls[0]?.[0]).toMatch(/Program Files[\\/]Google/);
  });

  it("should fall back for the 32-bit folder too", () => {
    onPlatform("win32");
    vi.stubEnv("ProgramFiles(x86)", undefined);

    findChrome();

    expect(existsSyncSpy.mock.calls[1]?.[0]).toMatch(/Program Files \(x86\)[\\/]Google/);
  });

  it("should look in the per-user install location as well", () => {
    onPlatform("win32");
    vi.stubEnv("LOCALAPPDATA", "E:\\Local");
    existsSyncSpy.mockReturnValueOnce(false).mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(findChrome()).toMatch(/Local[\\/]Google/);
  });

  it("should skip the per-user location when the machine names none", () => {
    onPlatform("win32");
    vi.stubEnv("LOCALAPPDATA", "");

    findChrome();

    expect(existsSyncSpy).toHaveBeenCalledTimes(2);
  });

  it("should find Chrome where macOS installs it", () => {
    onPlatform("darwin");
    existsSyncSpy.mockReturnValue(true);

    expect(findChrome()).toMatch(
      /Applications[\\/]Google Chrome\.app[\\/]Contents[\\/]MacOS[\\/]Google Chrome$/
    );
  });

  it("should look under the user's own Applications folder on macOS too", () => {
    onPlatform("darwin");
    existsSyncSpy.mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(findChrome()).toMatch(/Users[\\/]someone[\\/]Applications/);
  });

  it("should accept Chromium on macOS when Chrome is not there", () => {
    onPlatform("darwin");
    existsSyncSpy.mockReturnValueOnce(false).mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(findChrome()).toMatch(
      /Applications[\\/]Chromium\.app[\\/]Contents[\\/]MacOS[\\/]Chromium$/
    );
  });

  it("should find Chrome where Linux installs it", () => {
    onPlatform("linux");
    existsSyncSpy.mockReturnValue(true);

    expect(findChrome()).toBe("/usr/bin/google-chrome");
  });

  it("should accept the stable channel on Linux", () => {
    onPlatform("linux");
    existsSyncSpy.mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(findChrome()).toBe("/usr/bin/google-chrome-stable");
  });

  it("should accept Chromium on Linux", () => {
    onPlatform("linux");
    existsSyncSpy.mockReturnValueOnce(false).mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(findChrome()).toBe("/usr/bin/chromium");
  });

  it("should find nothing when Chrome is not installed", () => {
    onPlatform("win32");

    expect(findChrome()).toBeUndefined();
  });

  it("should find nothing on a platform it knows no locations for", () => {
    onPlatform("aix");

    expect(findChrome()).toBeUndefined();
  });

  it("should not look anywhere on a platform it does not know", () => {
    onPlatform("aix");

    findChrome();

    expect(existsSyncSpy).not.toHaveBeenCalled();
  });
});

describe("writeChromePath()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    readFileSyncSpy.mockReturnValue("# where Chrome lives\nchromePath: ''\nllm: {}");
  });

  it("should patch the one line and leave the comments alone", () => {
    writeChromePath("/usr/bin/google-chrome");

    expect(written()).toBe(
      '# where Chrome lives\nchromePath: "/usr/bin/google-chrome"\nllm: {}'
    );
  });

  it("should double the backslashes of a Windows path, which YAML would eat", () => {
    writeChromePath("C:\\Program Files\\Google\\chrome.exe");

    expect(written()).toContain('chromePath: "C:\\\\Program Files\\\\Google\\\\chrome.exe"');
  });

  it("should write to the settings file in the config folder", () => {
    writeChromePath("/usr/bin/google-chrome");

    expect(writeFileSyncSpy.mock.calls[0]?.[0]).toMatch(/config[\\/]settings\.yaml$/);
  });

  it("should write it as text", () => {
    writeChromePath("/usr/bin/google-chrome");

    expect(writeFileSyncSpy.mock.calls[0]?.[2]).toBe("utf8");
  });

  it("should replace a path that was already set", () => {
    readFileSyncSpy.mockReturnValue('chromePath: "/old/chrome"');

    writeChromePath("/usr/bin/google-chrome");

    expect(written()).toBe('chromePath: "/usr/bin/google-chrome"');
  });

  it("should add the line when the settings file has none, rather than do nothing", () => {
    readFileSyncSpy.mockReturnValue("llm: {}");

    writeChromePath("/usr/bin/google-chrome");

    expect(written()).toBe(`llm: {}
chromePath: "/usr/bin/google-chrome"
`);
  });

  it("should not leave a blank line behind when the file already ends in one", () => {
    readFileSyncSpy.mockReturnValue("llm: {}\n");

    writeChromePath("/usr/bin/google-chrome");

    expect(written()).not.toContain("\n\n");
  });

  it("should keep a path containing a dollar sign, which is a replacement token", () => {
    readFileSyncSpy.mockReturnValue(`chromePath: ""`);

    writeChromePath("/opt/$HOME/chrome");

    expect(written()).toContain("/opt/$HOME/chrome");
  });

  it("should read the settings back as text before patching them", () => {
    writeChromePath("/usr/bin/google-chrome");

    expect(readFileSyncSpy.mock.calls[0]?.[1]).toBe("utf8");
  });

  it("should replace the whole line, not only up to what it matched", () => {
    readFileSyncSpy.mockReturnValue("chromePath: '' # set by setup");

    writeChromePath("/usr/bin/google-chrome");

    expect(written()).toBe('chromePath: "/usr/bin/google-chrome"');
  });

  it("should not patch a line that only mentions the setting in a comment", () => {
    readFileSyncSpy.mockReturnValue("# chromePath: where Chrome lives\nllm: {}");

    writeChromePath("/usr/bin/google-chrome");

    expect(written()).toContain("# chromePath: where Chrome lives");
  });

  it("should still record the path when the only mention is a comment", () => {
    readFileSyncSpy.mockReturnValue("# chromePath: where Chrome lives\nllm: {}");

    writeChromePath("/usr/bin/google-chrome");

    expect(written()).toContain('\nchromePath: "/usr/bin/google-chrome"');
  });
});
