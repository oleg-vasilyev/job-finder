import { afterEach, describe, expect, it, vi } from "vitest";


const windowsAutostart = { mechanism: "Windows Task Scheduler" };
const macosAutostart = { mechanism: "launchd" };

vi.mock("#setup/autostart/windows.ts", () => ({ windowsAutostart }));
vi.mock("#setup/autostart/macos.ts", () => ({ macosAutostart }));

// The pick happens at module scope against process.platform, so each case
// rebuilds the module rather than re-reading an export decided at first import.
const autostartOn = async (platform: string) => {
  vi.stubGlobal("process", { ...process, platform });
  vi.resetModules();

  return import("#setup/autostart/index.ts");
};


describe("autostart", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should pick Task Scheduler on Windows", async () => {
    const { autostart } = await autostartOn("win32");

    expect(autostart).toBe(windowsAutostart);
  });

  it("should pick launchd on a Mac", async () => {
    const { autostart } = await autostartOn("darwin");

    expect(autostart).toBe(macosAutostart);
  });

  it("should call both platforms supported", async () => {
    const windows = await autostartOn("win32");
    const mac = await autostartOn("darwin");

    expect(windows.autostartSupported).toBe(true);
    expect(mac.autostartSupported).toBe(true);
  });

  it("should say it has no autostart for Linux, which nobody has written yet", async () => {
    const { autostartSupported } = await autostartOn("linux");

    expect(autostartSupported).toBe(false);
  });

  it("should name the platform it cannot start, rather than fail silently", async () => {
    const { autostart } = await autostartOn("linux");

    expect(autostart.mechanism).toBe("no autostart for linux");
  });

  it("should report nothing installed on a platform it does not support", async () => {
    const { autostart } = await autostartOn("linux");

    expect(autostart.isInstalled()).toBe(false);
  });

  it("should refuse to install on a platform it does not support", async () => {
    const { autostart } = await autostartOn("linux");

    await expect(autostart.install()).rejects.toThrow("autostart is not implemented for linux");
  });

  it("should report no legacy task on a platform that never had one", async () => {
    const { autostart } = await autostartOn("linux");

    expect(autostart.removeLegacySearchTask()).toBe(false);
  });
});
