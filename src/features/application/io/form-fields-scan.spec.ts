import { beforeEach, describe, expect, it, vi } from "vitest";
import { Control, NOT_A_QUESTION } from "#application/domain/application-states.ts";
import { PlaywrightStub } from "#application/io/playwright.stub.ts";


const MAX_FIELDS = 40;
const NAV_TIMEOUT_MS = 45000;
const SETTLE_MS = 3500;

const playwright = new PlaywrightStub();

vi.mock("playwright-core", () => playwright.module);

const { extractFormFields } = await import("#application/io/form-fields-scan.ts");

const FORM_URL = "https://jobs.lever.co/acme/4055/apply";

describe("extractFormFields()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    playwright.evaluateSpy.mockReturnValue([]);
  });

  it("should drive the installed Chrome rather than a bundled browser", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.launchSpy).toHaveBeenCalledWith({ channel: "chrome", headless: true });
  });

  it("should open a window tall enough for a long form", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.newPageSpy).toHaveBeenCalledWith({
      viewport: { width: 1280, height: 1600 },
    });
  });

  it("should open the form it was given", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.gotoSpy.mock.calls[0]?.[0]).toBe(FORM_URL);
  });

  it("should give up on a page that will not load rather than hang the poll loop", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.gotoSpy.mock.calls[0]?.[1]).toEqual({
      waitUntil: "domcontentloaded",
      timeout: NAV_TIMEOUT_MS,
    });
  });

  it("should let the form's own scripts draw their fields before reading it", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.waitForTimeoutSpy).toHaveBeenCalledWith(SETTLE_MS);
  });

  it("should hand the page the controls it counts as fields", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.argsEvaluatedWith()["control"]).toEqual(Control);
  });

  it("should hand the page the input types that are not questions", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.argsEvaluatedWith()["notAQuestion"]).toEqual(NOT_A_QUESTION);
  });

  it("should cap how many fields it brings back, since the prompt has to hold them", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.argsEvaluatedWith()["maxFields"]).toBe(MAX_FIELDS);
  });

  it("should return the fields the page reported", async () => {
    const fields = [{ label: "Full name", type: "text", required: true }];
    playwright.evaluateSpy.mockReturnValue(fields);

    expect(await extractFormFields(FORM_URL)).toEqual(fields);
  });

  it("should close the browser, or a failed scan leaks a Chrome per pass", async () => {
    await extractFormFields(FORM_URL);

    expect(playwright.closeSpy).toHaveBeenCalledTimes(1);
  });

  it("should close the browser when the page will not load either", async () => {
    playwright.gotoSpy.mockImplementation(() => {
      throw new Error("net::ERR_TIMED_OUT");
    });

    await expect(extractFormFields(FORM_URL)).rejects.toThrow("net::ERR_TIMED_OUT");
    expect(playwright.closeSpy).toHaveBeenCalledTimes(1);
  });

  it("should let the caller see why the scan failed", async () => {
    playwright.launchSpy.mockRejectedValue(new Error("chrome is not installed"));

    await expect(extractFormFields(FORM_URL)).rejects.toThrow("chrome is not installed");
  });
});
