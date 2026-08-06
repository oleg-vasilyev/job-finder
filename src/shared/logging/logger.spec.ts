import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnvStub } from "#shared/config/env.stub.ts";


const ONCE = 1;

const NEVER = 0;

const env = new EnvStub();

vi.mock("#shared/config/env.ts", () => env.module);

const loggerWithLevel = async (level: string | undefined) => {
  vi.resetModules();
  env.loadEnvSpy.mockReturnValue(level === undefined ? {} : { LOG_LEVEL: level });

  const { createLogger } = await import("#shared/logging/logger.ts");

  return createLogger("scope");
};

describe("createLogger()", () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();

    logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should read the threshold through the one env reader, not from process.env", async () => {
    await loggerWithLevel("warn");

    expect(env.loadEnvSpy).toHaveBeenCalled();
  });

  it("should default to info and print it", async () => {
    const log = await loggerWithLevel(undefined);

    log.info("hello");

    expect(logSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should swallow debug at the default level", async () => {
    const log = await loggerWithLevel(undefined);

    log.debug("noise");

    expect(logSpy).toHaveBeenCalledTimes(NEVER);
  });

  it("should print debug once the level allows it", async () => {
    const log = await loggerWithLevel("debug");

    log.debug("detail");

    expect(logSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should send warnings to console.warn", async () => {
    const log = await loggerWithLevel("info");

    log.warn("careful");

    expect(warnSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should send errors to console.error", async () => {
    const log = await loggerWithLevel("info");

    log.error("broken");

    expect(errorSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should suppress everything below the threshold", async () => {
    const log = await loggerWithLevel("error");

    log.debug("a");
    log.info("b");
    log.warn("c");

    expect(logSpy).toHaveBeenCalledTimes(NEVER);
    expect(warnSpy).toHaveBeenCalledTimes(NEVER);
  });

  it("should still print at the threshold itself", async () => {
    const log = await loggerWithLevel("error");

    log.error("boom");

    expect(errorSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should fall back to info when the level is nonsense", async () => {
    const log = await loggerWithLevel("banana");

    log.info("hello");

    expect(logSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should still hide debug when the level is nonsense", async () => {
    const log = await loggerWithLevel("banana");

    log.debug("detail");

    expect(logSpy).toHaveBeenCalledTimes(NEVER);
  });

  it("should accept an upper case level", async () => {
    const log = await loggerWithLevel("DEBUG");

    log.debug("detail");

    expect(logSpy).toHaveBeenCalledTimes(ONCE);
  });

  it("should tag the line with the level and scope", async () => {
    const log = await loggerWithLevel("info");

    log.info("hello");

    expect(logSpy.mock.calls[0]?.[0]).toContain("INFO  scope: hello");
  });

  it("should pad the level so scopes line up across lines", async () => {
    const log = await loggerWithLevel("info");

    log.error("boom");

    expect(errorSpy.mock.calls[0]?.[0]).toContain("ERROR scope: boom");
  });

  it("should stamp the line with an ISO timestamp", async () => {
    const log = await loggerWithLevel("info");

    log.info("hello");

    expect(logSpy.mock.calls[0]?.[0]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });
});
