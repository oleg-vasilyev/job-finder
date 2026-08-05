import { beforeEach, describe, expect, it, vi } from "vitest";


const createAlertsSpy = vi.fn();
const createCallbackActionsSpy = vi.fn();
const registerCommandsSpy = vi.fn();
const createDispatcherSpy = vi.fn();
const reportFatalErrorsSpy = vi.fn();
const createPendingCancelSpy = vi.fn();
const createPipelineRunnerSpy = vi.fn();
const createSchedulerSpy = vi.fn();

vi.mock("#bot/io/warnings/alerts.ts", () => ({ createAlerts: () => createAlertsSpy() }));

vi.mock("#bot/io/chat/callbacks.ts", () => ({
  createCallbackActions: (pendingCancel: unknown) => createCallbackActionsSpy(pendingCancel),
}));

vi.mock("#bot/io/chat/commands.ts", () => ({ registerCommands: () => registerCommandsSpy() }));

vi.mock("#bot/io/chat/dispatch.ts", () => ({
  createDispatcher: (pendingCancel: unknown, actions: unknown) =>
    createDispatcherSpy(pendingCancel, actions),
}));

vi.mock("#bot/io/warnings/fatal.ts", () => ({
  reportFatalErrors: (alerts: unknown) => reportFatalErrorsSpy(alerts),
}));

vi.mock("#bot/io/chat/pending-cancel.ts", () => ({
  createPendingCancel: () => createPendingCancelSpy(),
}));

vi.mock("#bot/io/pipeline-run.ts", () => ({
  createPipelineRunner: (alerts: unknown) => createPipelineRunnerSpy(alerts),
}));

vi.mock("#bot/io/scheduler.ts", () => ({ createScheduler: (parts: unknown) => createSchedulerSpy(parts) }));

const { createBot } = await import("#bot/bot-feature.ts");

const alerts = { alert: vi.fn() };
const pendingCancel = { arm: vi.fn() };
const pipeline = { start: vi.fn() };
const dispatcher = { handle: vi.fn() };
const actions = { approve: { ack: "Approving…" } };
const scheduler = { pollOnce: vi.fn(), runDueChecks: vi.fn() };

describe("createBot()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    createAlertsSpy.mockReturnValue(alerts);
    createPendingCancelSpy.mockReturnValue(pendingCancel);
    createPipelineRunnerSpy.mockReturnValue(pipeline);
    createCallbackActionsSpy.mockReturnValue(actions);
    createDispatcherSpy.mockReturnValue(dispatcher);
    createSchedulerSpy.mockReturnValue(scheduler);
    registerCommandsSpy.mockResolvedValue(undefined);
  });

  it("should build each stateful piece exactly once", () => {
    createBot();

    expect([
      createAlertsSpy.mock.calls.length,
      createPendingCancelSpy.mock.calls.length,
      createPipelineRunnerSpy.mock.calls.length,
      createDispatcherSpy.mock.calls.length,
    ]).toEqual([1, 1, 1, 1]);
  });

  it("should give the pipeline runner the alerts it reports through", () => {
    createBot();

    expect(createPipelineRunnerSpy).toHaveBeenCalledWith(alerts);
  });

  it("should give the callback actions the pending cancellation they arm", () => {
    createBot();

    expect(createCallbackActionsSpy).toHaveBeenCalledWith(pendingCancel);
  });

  it("should give the dispatcher the same pending cancellation the buttons arm", () => {
    createBot();

    expect(createDispatcherSpy).toHaveBeenCalledWith(pendingCancel, actions);
  });

  it("should not touch Telegram until it is started", () => {
    createBot();

    expect(registerCommandsSpy).not.toHaveBeenCalled();
  });

  it("should not install the crash handlers until it is started", () => {
    createBot();

    expect(reportFatalErrorsSpy).not.toHaveBeenCalled();
  });

  it("should install the crash handlers on start", async () => {
    await createBot().start();

    expect(reportFatalErrorsSpy).toHaveBeenCalledWith(alerts);
  });

  it("should register the command menu on start", async () => {
    await createBot().start();

    expect(registerCommandsSpy).toHaveBeenCalledTimes(1);
  });

  it("should install the crash handlers before anything can crash", async () => {
    await createBot().start();

    expect(reportFatalErrorsSpy.mock.invocationCallOrder[0]).toBeLessThan(
      registerCommandsSpy.mock.invocationCallOrder[0] ?? Infinity
    );
  });

  it("should build the scheduler out of the pieces it made", async () => {
    await createBot().start();

    expect(createSchedulerSpy).toHaveBeenCalledWith({ alerts, dispatcher, pipeline });
  });

  it("should hand back the scheduler for the loop to drive", async () => {
    expect(await createBot().start()).toBe(scheduler);
  });

  it("should build no scheduler until it is started", () => {
    createBot();

    expect(createSchedulerSpy).not.toHaveBeenCalled();
  });
});
