import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";


const env = new EnvStub();
const execFileSyncSpy = vi.fn();
const mkdirSyncSpy = vi.fn();
const writeFileSyncSpy = vi.fn();
const saySpy = vi.fn();

vi.mock("node:child_process", () => ({
  execFileSync: (file: string, args: string[], options: unknown) =>
    execFileSyncSpy(file, args, options),
}));

vi.mock("node:fs", () => ({
  mkdirSync: (path: string, options: unknown) => mkdirSyncSpy(path, options),
  writeFileSync: (path: string, contents: string, encoding: string) =>
    writeFileSyncSpy(path, contents, encoding),
}));

vi.mock("node:os", () => ({ homedir: () => "/Users/alex" }));

vi.mock("#shared/config/env.ts", () => env.module);

vi.mock("#setup/io/console.ts", () => ({ say: (line?: string) => saySpy(line) }));

const { macosAutostart } = await import("#setup/autostart/macos.ts");

const LABEL = "com.jobfinder.bot";

const plistWritten = (): string => String(writeFileSyncSpy.mock.calls[0]?.[1] ?? "");

const commandsRun = (): string[] =>
  execFileSyncSpy.mock.calls.map((call) => `${String(call[0])} ${(call[1] as string[]).join(" ")}`);


describe("macosAutostart", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    execFileSyncSpy.mockReturnValue("");
  });

  it("should name launchd as what it registers with", () => {
    expect(macosAutostart.mechanism).toBe("launchd");
  });

  describe("isInstalled()", () => {
    it("should ask launchctl about the agent by its label", () => {
      macosAutostart.isInstalled();

      expect(execFileSyncSpy.mock.calls[0]?.[0]).toBe("launchctl");
      expect(execFileSyncSpy.mock.calls[0]?.[1]).toEqual(["print", `gui/0/${LABEL}`]);
    });

    it("should keep launchctl's own output off the wizard's screen", () => {
      macosAutostart.isInstalled();

      expect(execFileSyncSpy.mock.calls[0]?.[2]).toEqual({ stdio: "ignore" });
    });

    it("should call the agent installed when launchctl knows it", () => {
      expect(macosAutostart.isInstalled()).toBe(true);
    });

    it("should call it absent when launchctl does not", () => {
      execFileSyncSpy.mockImplementation(() => {
        throw new Error("Could not find service");
      });

      expect(macosAutostart.isInstalled()).toBe(false);
    });
  });

  describe("install()", () => {
    it("should create the LaunchAgents folder, which a fresh Mac has not got", async () => {
      await macosAutostart.install();

      expect(String(mkdirSyncSpy.mock.calls[0]?.[0])).toMatch(
        /Users[\\/]alex[\\/]Library[\\/]LaunchAgents$/
      );
      expect(mkdirSyncSpy.mock.calls[0]?.[1]).toEqual({ recursive: true });
    });

    it("should create the folder the agent will write its log into", async () => {
      await macosAutostart.install();

      expect(String(mkdirSyncSpy.mock.calls[1]?.[0])).toMatch(/[\\/]data$/);
    });

    it("should write the agent where launchd looks for it", async () => {
      await macosAutostart.install();

      expect(String(writeFileSyncSpy.mock.calls[0]?.[0])).toMatch(
        /Library[\\/]LaunchAgents[\\/]com\.jobfinder\.bot\.plist$/
      );
    });

    it("should start node with --env-file, without which the bot has no token", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toContain("<string>--env-file=.env</string>");
    });

    it("should point the agent at the listener rather than at a search pass", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toMatch(/project[\\/]src[\\/]telegram-listener\.ts<\/string>/);
    });

    it("should freeze the PATH of the terminal, since launchd starts with a bare one", async () => {
      vi.stubEnv("PATH", "/opt/homebrew/bin:/usr/bin");

      await macosAutostart.install();

      expect(plistWritten()).toContain("<string>/opt/homebrew/bin:/usr/bin</string>");

      vi.unstubAllEnvs();
    });

    it("should ask launchd to start the bot at login and keep it alive", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toContain("<key>RunAtLoad</key>");
      expect(plistWritten()).toContain("<key>KeepAlive</key>");
    });

    it("should send the bot's output to the log files the README names", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toMatch(/project[\\/]data[\\/]bot\.log<\/string>/);
      expect(plistWritten()).toMatch(/project[\\/]data[\\/]bot\.error\.log<\/string>/);
    });

    it("should write the agent as UTF-8, launchd refusing to parse anything else", async () => {
      await macosAutostart.install();

      expect(writeFileSyncSpy.mock.calls[0]?.[2]).toBe("utf8");
    });

    it("should create the log folder along with any parent it still lacks", async () => {
      await macosAutostart.install();

      expect(mkdirSyncSpy.mock.calls[1]?.[1]).toEqual({ recursive: true });
    });

    it("should escape an ampersand, which would otherwise break the XML", async () => {
      vi.stubEnv("PATH", "/opt/R&D/bin");

      await macosAutostart.install();

      expect(plistWritten()).toContain("/opt/R&amp;D/bin");
      expect(plistWritten()).not.toContain("/opt/R&D/bin");

      vi.unstubAllEnvs();
    });

    it("should escape angle brackets, which would otherwise open a tag", async () => {
      vi.stubEnv("PATH", "/opt/<weird>/bin");

      await macosAutostart.install();

      expect(plistWritten()).toContain("/opt/&lt;weird&gt;/bin");
      expect(plistWritten()).not.toContain("/opt/<weird>/bin");

      vi.unstubAllEnvs();
    });

    it("should start the bot with the node that ran the wizard", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toContain(`<string>${process.execPath}</string>`);
    });

    it("should run the agent from the project folder, which the .env path needs", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toMatch(/<key>WorkingDirectory<\/key>\s*<string>[^<]*project[^<]*<\/string>/);
    });

    it("should unload an older copy of the agent before bootstrapping the new one", async () => {
      await macosAutostart.install();

      expect(execFileSyncSpy.mock.calls[0]).toEqual([
        "launchctl",
        ["bootout", `gui/0/${LABEL}`],
        { stdio: "ignore" },
      ]);
    });

    it("should let bootstrap and kickstart report to the terminal, unlike the bootout", async () => {
      await macosAutostart.install();

      expect(execFileSyncSpy.mock.calls[1]?.[2]).toEqual({ stdio: "inherit" });
      expect(execFileSyncSpy.mock.calls[2]?.[2]).toEqual({ stdio: "inherit" });
    });

    it("should send the bot's log where the plist says, not to the wizard's screen", async () => {
      await macosAutostart.install();

      expect(plistWritten()).toMatch(
        /<key>StandardOutPath<\/key>\s*<string>[^<]*bot\.log<\/string>/
      );
      expect(plistWritten()).toMatch(
        /<key>StandardErrorPath<\/key>\s*<string>[^<]*bot\.error\.log<\/string>/
      );
    });

    it("should carry on when there was no older copy to unload", async () => {
      execFileSyncSpy.mockImplementationOnce(() => {
        throw new Error("Could not find service");
      });

      await expect(macosAutostart.install()).resolves.toBeUndefined();
      expect(commandsRun()).toHaveLength(3);
    });

    it("should bootstrap the agent and then start it", async () => {
      await macosAutostart.install();

      expect(commandsRun()[1]).toMatch(
        /^launchctl bootstrap gui\/0 .*LaunchAgents[\\/]com\.jobfinder\.bot\.plist$/
      );
      expect(commandsRun()[2]).toBe(`launchctl kickstart gui/0/${LABEL}`);
    });

    it("should print every launchctl command, since this path has never run on a Mac", async () => {
      await macosAutostart.install();

      const printed = saySpy.mock.calls.map((call) => String(call[0]));
      expect(printed.some((line) => line.includes("launchctl bootstrap"))).toBe(true);
      expect(printed.some((line) => line.includes("launchctl kickstart"))).toBe(true);
    });

    it("should say where the agent was written, so it can be finished by hand", async () => {
      await macosAutostart.install();

      const printed = saySpy.mock.calls.map((call) => String(call[0]));
      expect(
        printed.some((line) => line.startsWith("  wrote ") && line.endsWith(`${LABEL}.plist`))
      ).toBe(true);
    });

    it("should tell the user where the logs are, there being no window to watch", async () => {
      await macosAutostart.install();

      expect(saySpy).toHaveBeenCalledWith("  logs: data/bot.log and data/bot.error.log");
    });
  });

  describe("removeLegacySearchTask()", () => {
    it("should report nothing removed: macOS never had a separate search agent", () => {
      expect(macosAutostart.removeLegacySearchTask()).toBe(false);
    });

    it("should not reach launchctl to find that out", () => {
      macosAutostart.removeLegacySearchTask();

      expect(execFileSyncSpy).not.toHaveBeenCalled();
    });
  });
});
