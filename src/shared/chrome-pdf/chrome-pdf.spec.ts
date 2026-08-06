import { beforeEach, describe, expect, it, vi } from "vitest";


interface SpawnResult {
  error?: Error;
  status?: number | null;
  stderr?: string;
}

type SpawnOptions = Record<string, unknown>;

const spawnSyncSpy =
  vi.fn<
    (command: string, second: string[] | SpawnOptions, third?: SpawnOptions) => SpawnResult
  >();

const existsSyncSpy = vi.fn<(path: string) => boolean>();

const settings = { packages: { chromePath: "C:/chrome.exe" } };

vi.mock("node:child_process", () => ({
  spawnSync: (command: string, second: string[] | SpawnOptions, third?: SpawnOptions) =>
    spawnSyncSpy(command, second, third),
}));

vi.mock("node:fs", () => ({ existsSync: (path: string) => existsSyncSpy(path) }));

vi.mock("#shared/config/config-instance.ts", () => ({ config: settings }));

const { htmlToPdf } = await import("#shared/chrome-pdf/chrome-pdf.ts");

const commandUsed = (): string => spawnSyncSpy.mock.calls[0]?.[0] ?? "";

const argsUsed = (): string[] => {
  const second = spawnSyncSpy.mock.calls[0]?.[1];

  return Array.isArray(second) ? second : [];
};

const optionsUsed = (): SpawnOptions => {
  const [, second, third] = spawnSyncSpy.mock.calls[0] ?? [];

  return third ?? (Array.isArray(second) ? {} : (second ?? {}));
};

describe("htmlToPdf()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    settings.packages.chromePath = "C:/chrome.exe";
    spawnSyncSpy.mockReturnValue({ status: 0 });
    existsSyncSpy.mockReturnValue(true);
  });

  it("should run the Chrome the settings point at", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(commandUsed()).toBe("C:/chrome.exe");
  });

  it("should run headless, since this happens on a machine with no one watching", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(argsUsed()).toContain("--headless=new");
  });

  it("should write the PDF where it was told to", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(argsUsed()).toContain("--print-to-pdf=/tmp/cv.pdf");
  });

  it("should leave out the header and footer Chrome would otherwise stamp on a CV", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(argsUsed()).toContain("--no-pdf-header-footer");
  });

  it("should open the page as a file url, not as a bare path", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(argsUsed().at(-1)).toMatch(/^file:\/\/\//);
  });

  it("should turn the GPU off, which a headless render on a server has none of", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(argsUsed()).toContain("--disable-gpu");
  });

  it("should read Chrome's output as text, not as bytes", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["encoding"]).toBe("utf8");
  });

  it("should cut a huge stderr, so one failed render cannot fill the log", () => {
    existsSyncSpy.mockReturnValue(false);
    spawnSyncSpy.mockReturnValue({ status: 0, stderr: "e".repeat(2000) });

    let message = "";
    try {
      htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");
    } catch (failure) {
      message = (failure as Error).message;
    }

    expect(message).toMatch(/e{500}/);
    expect(message).not.toMatch(/e{501}/);
  });

  it("should refuse a Chrome that exited non-zero, whatever is on disk", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "no usable sandbox" });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("chrome exited with 1");
  });

  it("should quote what Chrome said when it exited non-zero", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "no usable sandbox" });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("no usable sandbox");
  });

  it("should cut a huge stderr on a non-zero exit too", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "e".repeat(2000) });

    let message = "";
    try {
      htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");
    } catch (failure) {
      message = (failure as Error).message;
    }

    expect(message).not.toMatch(/e{501}/);
  });

  it("should not look for the PDF at all when Chrome exited non-zero", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "no usable sandbox" });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow();
    expect(existsSyncSpy).not.toHaveBeenCalled();
  });

  it("should survive a failed render that printed nothing", () => {
    existsSyncSpy.mockReturnValue(false);
    spawnSyncSpy.mockReturnValue({ status: 0 });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("did not produce PDF");
  });

  it("should return quietly once the PDF is on disk", () => {
    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).not.toThrow();
  });

  it("should rethrow the failure when Chrome could not be started", () => {
    spawnSyncSpy.mockReturnValue({ error: new Error("ENOENT") });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("ENOENT");
  });

  it("should refuse a run that exited cleanly but wrote no PDF", () => {
    existsSyncSpy.mockReturnValue(false);

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("did not produce PDF");
  });

  it("should include Chrome's complaint when there is no PDF", () => {
    existsSyncSpy.mockReturnValue(false);
    spawnSyncSpy.mockReturnValue({ status: 0, stderr: "cannot find profile" });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("cannot find profile");
  });

  it("should refuse a run Chrome exited badly from, whatever is on disk", () => {
    spawnSyncSpy.mockReturnValue({ status: 21, stderr: "profile is locked" });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("chrome exited with 21");
  });

  it("should not pass off a PDF left by an earlier render as this one's", () => {
    existsSyncSpy.mockReturnValue(true);
    spawnSyncSpy.mockReturnValue({ status: 1 });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("chrome exited with 1");
  });

  it("should include Chrome's complaint when it exited badly", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "profile is locked" });

    expect(() => htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf")).toThrow("profile is locked");
  });

  it("should cut that complaint too, a bad exit being the noisier of the two", () => {
    spawnSyncSpy.mockReturnValue({ status: 1, stderr: "e".repeat(2000) });

    let message = "";
    try {
      htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");
    } catch (failure) {
      message = (failure as Error).message;
    }

    expect(message).toMatch(/e{500}/);
    expect(message).not.toMatch(/e{501}/);
  });

  it("should look for the PDF at the path it asked Chrome to write", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/out.pdf");

    expect(existsSyncSpy).toHaveBeenCalledWith("/tmp/out.pdf");
  });

  it("should cap how long Chrome may take, so a hung render cannot stall the run", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["timeout"]).toBe(60000);
  });

  it("should not go through a shell for an executable, which needs none", () => {
    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["shell"]).toBeUndefined();
  });

  it("should hand a .cmd wrapper to the shell, which is the only way Windows runs one", () => {
    settings.packages.chromePath = "C:/tools/chrome.cmd";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["shell"]).toBe(true);
  });

  it("should treat a .bat wrapper the same way", () => {
    settings.packages.chromePath = "C:/tools/chrome.bat";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["shell"]).toBe(true);
  });

  it("should recognise a wrapper however the user capitalised it", () => {
    settings.packages.chromePath = "C:/tools/Chrome.CMD";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["shell"]).toBe(true);
  });

  it("should quote the wrapper path, so one with spaces reaches the shell whole", () => {
    settings.packages.chromePath = "C:/Program Files/chrome.cmd";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(commandUsed()).toContain('"C:/Program Files/chrome.cmd"');
  });

  it("should pass no separate argument list to the shell, which would only be concatenated", () => {
    settings.packages.chromePath = "C:/tools/chrome.cmd";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(spawnSyncSpy).toHaveBeenCalledTimes(1);
    expect(Array.isArray(spawnSyncSpy.mock.calls[0]?.[1])).toBe(false);
  });

  it("should space the parts apart, or the shell is handed one long word", () => {
    settings.packages.chromePath = "C:/tools/chrome.cmd";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(commandUsed()).toContain('chrome.cmd" "--headless=new"');
  });

  it("should quote every argument it folds into the command line", () => {
    settings.packages.chromePath = "C:/tools/chrome.cmd";

    htmlToPdf("/tmp/cv.html", "/tmp/out.pdf");

    expect(commandUsed()).toContain('"--print-to-pdf=/tmp/out.pdf"');
    expect(commandUsed()).toMatch(/"file:\/\/\/\S*cv\.html"/);
  });

  it("should still cap a wrapper's time and read its output as text", () => {
    settings.packages.chromePath = "C:/tools/chrome.cmd";

    htmlToPdf("/tmp/cv.html", "/tmp/cv.pdf");

    expect(optionsUsed()["timeout"]).toBe(60000);
    expect(optionsUsed()["encoding"]).toBe("utf8");
  });
});
