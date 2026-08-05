import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";


const existsSyncSpy = vi.fn<(path: string) => boolean>();
const readFileSyncSpy = vi.fn<(path: string, encoding: string) => string>();
const parseSpy = vi.fn<(text: string) => unknown>();

vi.mock("node:fs", () => ({
  existsSync: (path: string) => existsSyncSpy(path),
  readFileSync: (path: string, encoding: string) => readFileSyncSpy(path, encoding),
}));

vi.mock("yaml", () => ({ parse: (text: string) => parseSpy(text) }));

// The path is built at module scope, so the module has to be rebuilt per test —
// otherwise a mutant in that line is only ever evaluated once, by whichever
// test imported it first, and survives everything after.
const profileFile = async () => {
  vi.resetModules();

  return import("#shared/config/profile-file.ts");
};

describe("requireProfileText()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should hand back the file verbatim, since a prompt embeds it as written", async () => {
    readFileSyncSpy.mockReturnValue("identity:\n  name: Someone\n");

    const { requireProfileText } = await profileFile();

    expect(requireProfileText()).toBe("identity:\n  name: Someone\n");
  });

  it("should read the profile inside the profile folder", async () => {
    readFileSyncSpy.mockReturnValue("");

    const { requireProfileText } = await profileFile();
    requireProfileText();

    expect(readFileSyncSpy.mock.calls[0]?.[0]).toMatch(/profile[\\/]profile\.yaml$/);
  });

  it("should read it as text, not as bytes", async () => {
    readFileSyncSpy.mockReturnValue("");

    const { requireProfileText } = await profileFile();
    requireProfileText();

    expect(readFileSyncSpy.mock.calls[0]?.[1]).toBe("utf8");
  });

  it("should let a missing profile throw, because scoring against nothing is worse", async () => {
    readFileSyncSpy.mockImplementation(() => {
      throw new Error("ENOENT");
    });

    const { requireProfileText } = await profileFile();

    expect(() => requireProfileText()).toThrow("ENOENT");
  });

  it("should not ask whether the file exists first — the read is the check", async () => {
    readFileSyncSpy.mockReturnValue("");

    const { requireProfileText } = await profileFile();
    requireProfileText();

    expect(existsSyncSpy).not.toHaveBeenCalled();
  });
});

describe("requireProfileData()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should hand back the parsed profile", async () => {
    readFileSyncSpy.mockReturnValue("identity: {}");
    parseSpy.mockReturnValue({ identity: { name: "Someone" } });

    const { requireProfileData } = await profileFile();

    expect(requireProfileData()).toEqual({ identity: { name: "Someone" } });
  });

  it("should parse the text it read, not the path", async () => {
    readFileSyncSpy.mockReturnValue("identity: {}");
    parseSpy.mockReturnValue({});

    const { requireProfileData } = await profileFile();
    requireProfileData();

    expect(parseSpy).toHaveBeenCalledWith("identity: {}");
  });

  it("should treat an empty file as an empty map, since parsing one yields null", async () => {
    readFileSyncSpy.mockReturnValue("");
    parseSpy.mockReturnValue(null);

    const { requireProfileData } = await profileFile();

    expect(requireProfileData()).toEqual({});
  });

  it("should let a missing profile throw, since the CV cannot be written without one", async () => {
    readFileSyncSpy.mockImplementation(() => {
      throw new Error("ENOENT");
    });

    const { requireProfileData } = await profileFile();

    expect(() => requireProfileData()).toThrow("ENOENT");
  });

  it("should not ask whether the file exists first — the read is the check", async () => {
    readFileSyncSpy.mockReturnValue("");
    parseSpy.mockReturnValue({});

    const { requireProfileData } = await profileFile();
    requireProfileData();

    expect(existsSyncSpy).not.toHaveBeenCalled();
  });
});

describe("readProfileData()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return the parsed profile", async () => {
    existsSyncSpy.mockReturnValue(true);
    readFileSyncSpy.mockReturnValue("identity: {}");
    parseSpy.mockReturnValue({ identity: {} });

    const { readProfileData } = await profileFile();

    expect(readProfileData()).toEqual({ identity: {} });
  });

  it("should read the same profile file, as text", async () => {
    existsSyncSpy.mockReturnValue(true);
    readFileSyncSpy.mockReturnValue("");
    parseSpy.mockReturnValue({});

    const { readProfileData } = await profileFile();
    readProfileData();

    expect(readFileSyncSpy.mock.calls[0]).toEqual([
      expect.stringMatching(/profile[\\/]profile\.yaml$/),
      "utf8",
    ]);
  });

  it("should ask about the same path it would read", async () => {
    existsSyncSpy.mockReturnValue(false);

    const { readProfileData } = await profileFile();
    readProfileData();

    expect(existsSyncSpy.mock.calls[0]?.[0]).toMatch(/profile[\\/]profile\.yaml$/);
  });

  it("should return an empty map when setup has not copied the template yet", async () => {
    existsSyncSpy.mockReturnValue(false);

    const { readProfileData } = await profileFile();

    expect(readProfileData()).toEqual({});
  });

  it("should not read a file it has just been told is absent", async () => {
    existsSyncSpy.mockReturnValue(false);

    const { readProfileData } = await profileFile();
    readProfileData();

    expect(readFileSyncSpy).not.toHaveBeenCalled();
  });

  it("should treat an empty file as an empty map, since parsing one yields null", async () => {
    existsSyncSpy.mockReturnValue(true);
    readFileSyncSpy.mockReturnValue("");
    parseSpy.mockReturnValue(null);

    const { readProfileData } = await profileFile();

    expect(readProfileData()).toEqual({});
  });
});
