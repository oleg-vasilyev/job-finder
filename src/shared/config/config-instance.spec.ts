import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeriveConfigStub } from "#shared/config/derive-config.stub.ts";
import { ProfileFileStub } from "#shared/config/profile-file.stub.ts";


const existsSyncSpy = vi.fn<(path: string) => boolean>();
const readFileSyncSpy = vi.fn<(path: string, encoding: string) => string>();
const parseSpy = vi.fn<(text: string) => unknown>();

const derived = new DeriveConfigStub();
const profile = new ProfileFileStub();

vi.mock("node:fs", () => ({
  existsSync: (path: string) => existsSyncSpy(path),
  readFileSync: (path: string, encoding: string) => readFileSyncSpy(path, encoding),
}));

vi.mock("yaml", () => ({ parse: (text: string) => parseSpy(text) }));

vi.mock("#shared/config/derive-config.ts", () => derived.module);

vi.mock("#shared/config/profile-file.ts", () => profile.module);

const buildConfig = async () => {
  vi.resetModules();

  return import("#shared/config/config-instance.ts");
};

describe("the config instance", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    existsSyncSpy.mockReturnValue(true);
    readFileSyncSpy.mockReturnValue("llm: {}");
    parseSpy.mockReturnValue({ llm: {} });
    derived.deriveConfigSpy.mockReturnValue({
      dbPath: "data/jobs.db",
      llm: {
        scoringModel: "sonnet",
        scoringEffort: null,
        packageModel: "sonnet",
        packageEffort: null,
        scoreBatchSize: 8,
      },
      packages: { outDir: "out/packages", chromePath: "" },
      thresholds: { prepare: 75, review: 60 },
      schedule: { boardMinutes: 1, mailMinutes: 2, pipelineHours: 3 },
      titleFilter: { include: [], exclude: [] },
      atsWatchlist: { greenhouse: [], lever: [], ashby: [] },
      remotive: { searches: [] },
      linkedinGuest: { pagesPerSearch: 2, searches: [] },
    });
    profile.readProfileDataSpy.mockReturnValue({ identity: {} });
  });

  it("should export whatever the derivation returned, and decide nothing itself", async () => {
    const { config } = await buildConfig();

    expect(config.thresholds).toEqual({ prepare: 75, review: 60 });
  });

  it("should hand the parsed settings file to the derivation", async () => {
    await buildConfig();

    expect(derived.settingsGiven()).toEqual({ llm: {} });
  });

  it("should hand the profile to the derivation, so the search can come from it", async () => {
    await buildConfig();

    expect(derived.profileGiven()).toEqual({ identity: {} });
  });

  it("should read settings.yaml out of the config folder, as text", async () => {
    await buildConfig();

    expect(readFileSyncSpy.mock.calls[0]).toEqual([
      expect.stringMatching(/config[\\/]settings\.yaml$/),
      "utf8",
    ]);
  });

  it("should ask about the same path it would read", async () => {
    existsSyncSpy.mockReturnValue(false);

    await buildConfig();

    expect(existsSyncSpy.mock.calls[0]?.[0]).toMatch(/config[\\/]settings\.yaml$/);
  });

  it("should derive from an empty map when the user has no settings file", async () => {
    existsSyncSpy.mockReturnValue(false);

    await buildConfig();

    expect(derived.settingsGiven()).toEqual({});
  });

  it("should not read a settings file it has been told is absent", async () => {
    existsSyncSpy.mockReturnValue(false);

    await buildConfig();

    expect(readFileSyncSpy).not.toHaveBeenCalled();
  });

  it("should treat an empty settings file as an empty map, since parsing one yields null", async () => {
    parseSpy.mockReturnValue(null);

    await buildConfig();

    expect(derived.settingsGiven()).toEqual({});
  });

  it("should build the config once, when the module is first imported", async () => {
    await buildConfig();

    expect(derived.deriveConfigSpy).toHaveBeenCalledTimes(1);
  });
});
