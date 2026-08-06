import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";


const env = new EnvStub();
const repository = new RepositoryStub();

const copyFileSyncSpy = vi.fn();
const existsSyncSpy = vi.fn();
const readFileSyncSpy = vi.fn();
const parseSpy = vi.fn();
const execFileSyncSpy = vi.fn();

vi.mock("node:child_process", () => ({
  execFileSync: (command: string, args: string[], options: unknown) =>
    execFileSyncSpy(command, args, options),
}));

vi.mock("node:fs", () => ({
  copyFileSync: (from: string, to: string) => copyFileSyncSpy(from, to),
  existsSync: (path: string) => existsSyncSpy(path),
  readFileSync: (path: string, encoding: string) => readFileSyncSpy(path, encoding),
}));

vi.mock("yaml", () => ({ parse: (text: string) => parseSpy(text) }));

vi.mock("#shared/config/env.ts", () => env.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

const { copyMissingTemplates, countStoredJobs, isClaudeInstalled, readChromePath, readProfileIdentity } =
  await import("#setup/io/project-files.ts");

describe("copyMissingTemplates()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    existsSyncSpy.mockReturnValue(true);
  });

  it("should copy nothing when every file is already there", () => {
    expect(copyMissingTemplates()).toEqual([]);
  });

  it("should not overwrite a file the user has filled in", () => {
    copyMissingTemplates();

    expect(copyFileSyncSpy).not.toHaveBeenCalled();
  });

  it("should create the three files a first run needs", () => {
    existsSyncSpy.mockReturnValue(false);

    expect(copyMissingTemplates()).toEqual([
      ".env",
      "profile/profile.yaml",
      "config/settings.yaml",
    ]);
  });

  it("should copy each one from its example", () => {
    existsSyncSpy.mockReturnValue(false);

    copyMissingTemplates();

    expect(copyFileSyncSpy.mock.calls.map((call) => String(call[0]))).toEqual([
      expect.stringMatching(/project[\\/]\.env\.example$/),
      expect.stringMatching(/project[\\/]profile[\\/]profile\.example\.yaml$/),
      expect.stringMatching(/project[\\/]config[\\/]settings\.example\.yaml$/),
    ]);
  });

  it("should copy the profile and the settings into the installation's home", () => {
    existsSyncSpy.mockReturnValue(false);

    copyMissingTemplates();

    expect(copyFileSyncSpy.mock.calls.map((call) => String(call[1]))).toEqual([
      expect.stringMatching(/[\\/]project[\\/]\.env$/),
      expect.stringMatching(/[\\/]home[\\/]profile[\\/]profile\.yaml$/),
      expect.stringMatching(/[\\/]home[\\/]config[\\/]settings\.yaml$/),
    ]);
  });

  it("should leave .env in the checkout, since it is what names the home", () => {
    existsSyncSpy.mockReturnValue(false);

    copyMissingTemplates();

    expect(String(existsSyncSpy.mock.calls[0]?.[0])).toMatch(/[\\/]project[\\/]\.env$/);
  });

  it("should copy only the file that is missing", () => {
    existsSyncSpy.mockReturnValueOnce(true).mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(copyMissingTemplates()).toEqual(["profile/profile.yaml"]);
  });
});

describe("readProfileIdentity()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    readFileSyncSpy.mockReturnValue("identity: {}");
    parseSpy.mockReturnValue({ identity: { name: "Alex Doe", email: "alex@gmail.com" } });
  });

  it("should read the profile out of the profile folder", () => {
    readProfileIdentity();

    expect(readFileSyncSpy.mock.calls[0]?.[0]).toMatch(/profile[\\/]profile\.yaml$/);
  });

  it("should read the profile as text, not as bytes", () => {
    readProfileIdentity();

    expect(readFileSyncSpy.mock.calls[0]?.[1]).toBe("utf8");
  });

  it("should hand back the name and the address", () => {
    expect(readProfileIdentity()).toEqual({ name: "Alex Doe", email: "alex@gmail.com" });
  });

  it("should read a profile with no identity block as empty", () => {
    parseSpy.mockReturnValue({});

    expect(readProfileIdentity()).toEqual({ name: "", email: "" });
  });

  it("should read a missing name as empty", () => {
    parseSpy.mockReturnValue({ identity: { email: "alex@gmail.com" } });

    expect(readProfileIdentity().name).toBe("");
  });

  it("should read an empty profile file as empty rather than fail on it", () => {
    parseSpy.mockReturnValue(null);

    expect(readProfileIdentity()).toEqual({ name: "", email: "" });
  });

  it("should read a name that is not text as empty", () => {
    parseSpy.mockReturnValue({ identity: { name: 42 } });

    expect(readProfileIdentity().name).toBe("");
  });
});

describe("readChromePath()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    readFileSyncSpy.mockReturnValue("chromePath: ''");
    parseSpy.mockReturnValue({});
  });

  it("should read settings out of the config folder", () => {
    readChromePath();

    expect(readFileSyncSpy.mock.calls[0]?.[0]).toMatch(/config[\\/]settings\.yaml$/);
  });

  it("should read the settings as text, not as bytes", () => {
    readChromePath();

    expect(readFileSyncSpy.mock.calls[0]?.[1]).toBe("utf8");
  });

  it("should hand back the configured path", () => {
    parseSpy.mockReturnValue({ chromePath: "C:\\Chrome\\chrome.exe" });

    expect(readChromePath()).toBe("C:\\Chrome\\chrome.exe");
  });

  it("should hand back nothing when the setting is empty", () => {
    expect(readChromePath()).toBe("");
  });

  it("should read an empty settings file as no path rather than fail on it", () => {
    parseSpy.mockReturnValue(null);

    expect(readChromePath()).toBe("");
  });
});

describe("countStoredJobs()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should count through the repository rather than run its own SQL", async () => {
    repository.jobs.countAll.mockReturnValue(42);

    expect(await countStoredJobs()).toBe(42);
  });

  it("should report nothing for a database with no jobs in it", async () => {
    repository.jobs.countAll.mockReturnValue(0);

    expect(await countStoredJobs()).toBe(0);
  });
});

const onPlatform = (platform: string): void => {
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
};

const realPlatform = process.platform;

describe("isClaudeInstalled()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    execFileSyncSpy.mockReturnValue(Buffer.from(""));
  });

  afterEach(() => {
    onPlatform(realPlatform);
  });

  it("should say yes when the CLI can be located", () => {
    expect(isClaudeInstalled()).toBe(true);
  });

  it("should look for the claude command", () => {
    isClaudeInstalled();

    expect(execFileSyncSpy.mock.calls[0]?.[1]).toEqual(["claude"]);
  });

  it("should look with `where` on Windows", () => {
    onPlatform("win32");

    isClaudeInstalled();

    expect(execFileSyncSpy.mock.calls[0]?.[0]).toBe("where");
  });

  it("should look with `which` everywhere else", () => {
    onPlatform("linux");

    isClaudeInstalled();

    expect(execFileSyncSpy.mock.calls[0]?.[0]).toBe("which");
  });

  it("should say no rather than throw when it is not installed", () => {
    execFileSyncSpy.mockImplementation(() => {
      throw new Error("not found");
    });

    expect(isClaudeInstalled()).toBe(false);
  });

  it("should keep the locator quiet, since the wizard prints its own lines", () => {
    isClaudeInstalled();

    expect(execFileSyncSpy.mock.calls[0]?.[2]).toEqual({ stdio: "ignore" });
  });
});
