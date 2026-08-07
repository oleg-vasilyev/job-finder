import { beforeEach, describe, expect, it, vi } from "vitest";
import { ERROR_CHARS_IN_CHAT } from "#bot/domain/chat-error-cap.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import type { CallbackHandler } from "#bot/io/chat/callbacks.ts";
import type { PendingCancel } from "#bot/io/chat/pending-cancel.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";
import type { Update } from "#shared/telegram/telegram-client.ts";


const CHAT_ID = -100777;

const repository = new RepositoryStub();
const telegram = new TelegramClientStub();

const decodeCallbackDataSpy = vi.fn();
const routeForSpy = vi.fn();
const urlInSpy = vi.fn();
const isCancelReasonSpy = vi.fn();
const addJobByUrlSpy = vi.fn();
const cancelWithReasonSpy = vi.fn();
const sendReviewCardsSpy = vi.fn();

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#shared/telegram/callback-data.ts", () => ({
  decodeCallbackData: (data: string | undefined) => decodeCallbackDataSpy(data),
}));

vi.mock("#bot/domain/text-route.ts", () => ({
  routeFor: (text: string) => routeForSpy(text),
  urlIn: (text: string) => urlInSpy(text),
  isCancelReason: (text: string) => isCancelReasonSpy(text),
}));

vi.mock("#bot/io/chat/flows.ts", () => ({
  addJobByUrl: (url: string) => addJobByUrlSpy(url),
  cancelWithReason: (jobId: number, reason: string) => cancelWithReasonSpy(jobId, reason),
  sendReviewCards: () => sendReviewCardsSpy(),
}));

const { createDispatcher } = await import("#bot/io/chat/dispatch.ts");

const job = { id: 7, title: "Senior Frontend Engineer", company: "Acme" } as JobRecord;

const runSpy = vi.fn();

const actions: Record<string, CallbackHandler> = {
  approve: { ack: "Approving…", run: (context) => runSpy(context) },
};

const pendingCancel = { arm: vi.fn(), take: vi.fn(), isArmed: false } as unknown as PendingCancel;

const armed = (isArmed: boolean): PendingCancel =>
  ({ arm: vi.fn(), take: vi.fn().mockReturnValue(7), isArmed }) as unknown as PendingCancel;

const textUpdate = (text: string, chatId: number = CHAT_ID): Update =>
  ({ update_id: 1, message: { message_id: 4, chat: { id: chatId }, text } }) as Update;

const callbackUpdate = (data?: string): Update =>
  ({ update_id: 1, callback_query: { id: "cb-1", data } }) as Update;

describe("createDispatcher()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    telegram.sendTelegramSpy.mockResolvedValue(undefined);
    telegram.answerCallbackSpy.mockResolvedValue({ ok: true });
    decodeCallbackDataSpy.mockReturnValue({ action: "approve", jobId: 7 });
    routeForSpy.mockReturnValue("none");
    urlInSpy.mockReturnValue("https://acme.io/jobs/1");
    isCancelReasonSpy.mockReturnValue(true);
    repository.jobs.byId.mockReturnValue(job);
    runSpy.mockResolvedValue(undefined);
    addJobByUrlSpy.mockResolvedValue(undefined);
    cancelWithReasonSpy.mockResolvedValue(undefined);
    sendReviewCardsSpy.mockResolvedValue(undefined);
  });

  describe("a text message", () => {
    it("should ignore a message from another chat", async () => {
      await createDispatcher(pendingCancel, actions).handle(textUpdate("/review", 999));

      expect(routeForSpy).not.toHaveBeenCalled();
    });

    it("should trim the message before routing it", async () => {
      await createDispatcher(pendingCancel, actions).handle(textUpdate("  /review  "));

      expect(routeForSpy).toHaveBeenCalledWith("/review");
    });

    it("should add the link out of a message routed as an add", async () => {
      routeForSpy.mockReturnValue("add-url");

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/add https://acme.io/1"));

      expect(addJobByUrlSpy).toHaveBeenCalledWith("https://acme.io/jobs/1");
    });

    it("should add nothing when a message routed as an add holds no link after all", async () => {
      routeForSpy.mockReturnValue("add-url");
      urlInSpy.mockReturnValue(null);

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/add nothing"));

      expect(addJobByUrlSpy).not.toHaveBeenCalled();
    });

    it("should send the review batch for a message routed as a review", async () => {
      routeForSpy.mockReturnValue("review");

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/review"));

      expect(sendReviewCardsSpy).toHaveBeenCalledTimes(1);
    });

    it("should answer a message routed as help with the help text", async () => {
      routeForSpy.mockReturnValue("help");

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/help"));

      expect(telegram.textSent()).toContain("/add <url> — add a job manually");
    });

    it("should tell a bare /add what it is missing, rather than ignore it", async () => {
      routeForSpy.mockReturnValue("add-without-url");

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/add"));

      expect(telegram.textSent()).toContain("link to the job posting");
    });

    it("should not try to fetch anything for an /add with no link in it", async () => {
      routeForSpy.mockReturnValue("add-without-url");

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/add"));

      expect(addJobByUrlSpy).not.toHaveBeenCalled();
    });

    it("should say nothing to a message it does not recognise", async () => {
      await createDispatcher(pendingCancel, actions).handle(textUpdate("thanks"));

      expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
    });

    it("should report a route that failed", async () => {
      routeForSpy.mockReturnValue("review");
      sendReviewCardsSpy.mockRejectedValue(new Error("trello is down"));

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/review"));

      expect(telegram.textSent()).toBe("Failed: trello is down");
    });

    it("should cut a runaway failure message", async () => {
      routeForSpy.mockReturnValue("review");
      sendReviewCardsSpy.mockRejectedValue(new Error("e".repeat(500)));

      await createDispatcher(pendingCancel, actions).handle(textUpdate("/review"));

      expect(telegram.textSent()).toHaveLength("Failed: ".length + ERROR_CHARS_IN_CHAT);
    });

    it("should take a message as the cancellation reason when one is pending", async () => {
      const pending = armed(true);

      await createDispatcher(pending, actions).handle(textUpdate("salary too low"));

      expect(cancelWithReasonSpy).toHaveBeenCalledWith(7, "salary too low");
    });

    it("should not route a message it took as a cancellation reason", async () => {
      await createDispatcher(armed(true), actions).handle(textUpdate("salary too low"));

      expect(routeForSpy).not.toHaveBeenCalled();
    });

    it("should still route a command while a cancellation is pending", async () => {
      isCancelReasonSpy.mockReturnValue(false);
      routeForSpy.mockReturnValue("review");

      await createDispatcher(armed(true), actions).handle(textUpdate("/review"));

      expect(sendReviewCardsSpy).toHaveBeenCalledTimes(1);
    });

    it("should not take a message as a reason when nothing is pending", async () => {
      await createDispatcher(armed(false), actions).handle(textUpdate("salary too low"));

      expect(cancelWithReasonSpy).not.toHaveBeenCalled();
    });

    it("should ignore an update carrying no message at all", async () => {
      await createDispatcher(pendingCancel, actions).handle({ update_id: 1 } as Update);

      expect(routeForSpy).not.toHaveBeenCalled();
    });
  });

  describe("a button press", () => {
    it("should decode the payload the button carried", async () => {
      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(decodeCallbackDataSpy).toHaveBeenCalledWith("approve:7");
    });

    it("should look up the job the payload named", async () => {
      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(repository.jobs.byId).toHaveBeenCalledWith(7);
    });

    it("should acknowledge the tap with the action's own toast", async () => {
      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(telegram.answerCallbackSpy).toHaveBeenCalledWith("cb-1", "Approving…");
    });

    it("should run the action with the job and a label", async () => {
      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(runSpy).toHaveBeenCalledWith({
        job,
        label: "Senior Frontend Engineer — Acme",
        message: undefined,
      });
    });

    it("should hand the action the message the button was on", async () => {
      const update = {
        update_id: 1,
        callback_query: { id: "cb-1", data: "approve:7", message: { message_id: 4 } },
      } as Update;

      await createDispatcher(pendingCancel, actions).handle(update);

      expect(runSpy.mock.calls[0]?.[0]?.message).toEqual({ message_id: 4 });
    });

    it("should refuse a payload it could not decode", async () => {
      decodeCallbackDataSpy.mockReturnValue(null);

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate());

      expect(telegram.answerCallbackSpy).toHaveBeenCalledWith("cb-1", "Job not found");
    });

    it("should not look up a job for a payload it could not decode", async () => {
      decodeCallbackDataSpy.mockReturnValue(null);

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate());

      expect(repository.jobs.byId).not.toHaveBeenCalled();
    });

    it("should refuse a button whose action it does not know", async () => {
      decodeCallbackDataSpy.mockReturnValue({ action: "explode", jobId: 7 });

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("explode:7"));

      expect(telegram.answerCallbackSpy).toHaveBeenCalledWith("cb-1", "Job not found");
    });

    it("should refuse a button whose job is gone", async () => {
      repository.jobs.byId.mockReturnValue(undefined);

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(telegram.answerCallbackSpy).toHaveBeenCalledWith("cb-1", "Job not found");
    });

    it("should run nothing for a button it refused", async () => {
      repository.jobs.byId.mockReturnValue(undefined);

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(runSpy).not.toHaveBeenCalled();
    });

    it("should report an action that failed", async () => {
      runSpy.mockRejectedValue(new Error("trello is down"));

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(telegram.textSent()).toBe("Error: trello is down");
    });

    it("should acknowledge the tap before the action can fail", async () => {
      runSpy.mockRejectedValue(new Error("trello is down"));

      await createDispatcher(pendingCancel, actions).handle(callbackUpdate("approve:7"));

      expect(telegram.answerCallbackSpy).toHaveBeenCalledWith("cb-1", "Approving…");
    });

    it("should prefer the button over the message when an update carries both", async () => {
      const update = {
        update_id: 1,
        message: { message_id: 4, chat: { id: CHAT_ID }, text: "/review" },
        callback_query: { id: "cb-1", data: "approve:7" },
      } as Update;

      await createDispatcher(pendingCancel, actions).handle(update);

      expect(routeForSpy).not.toHaveBeenCalled();
    });
  });
});
