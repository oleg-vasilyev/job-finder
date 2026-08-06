import { beforeEach, describe, expect, it, vi } from "vitest";
import { PackageStub } from "#application/package.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import { COLUMNS } from "#shared/trello/board-columns.ts";
import type { PendingCancel } from "#bot/io/chat/pending-cancel.ts";
import type { TelegramMessage } from "#shared/telegram/telegram-client.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const repository = new RepositoryStub();
const telegram = new TelegramClientStub();
const packaging = new PackageStub();

const moveCardSpy = vi.fn();

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#bot/io/chat/card-moves.ts", () => ({
  moveCard: (job: unknown, column: string) => moveCardSpy(job, column),
}));

vi.mock("#application/package.ts", () => packaging.module);

const { createCallbackActions } = await import("#bot/io/chat/callbacks.ts");

const job = { id: 7, title: "Senior Frontend Engineer", company: "Acme" } as JobRecord;

const message = { message_id: 42, chat: { id: -100777 } } as unknown as TelegramMessage;

const pendingCancel: PendingCancel = { arm: vi.fn(), take: vi.fn(), isArmed: false };

const context = { job, label: "Senior Frontend Engineer — Acme", message };

const actions = () => createCallbackActions(pendingCancel);

describe("createCallbackActions()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    moveCardSpy.mockResolvedValue(undefined);
    packaging.presentForApprovalSpy.mockResolvedValue(undefined);
    telegram.editMessageTextSpy.mockResolvedValue({ ok: true });
    telegram.sendTelegramSpy.mockResolvedValue(undefined);
  });

  it("should offer exactly the four buttons a card can carry", () => {
    expect(Object.keys(actions()).sort()).toEqual(["approve", "cancel", "decline", "done"]);
  });

  describe("approve", () => {
    it("should acknowledge the tap before doing the work", () => {
      expect(actions()["approve"]?.ack).toBe("Approving…");
    });

    it("should replace the message, so the buttons cannot be pressed twice", async () => {
      await actions()["approve"]?.run(context);

      expect(telegram.editMessageTextSpy).toHaveBeenCalledWith(
        -100777,
        42,
        "✅ Approved: Senior Frontend Engineer — Acme\nPreparing the package…"
      );
    });

    it("should move the card into the approval column", async () => {
      await actions()["approve"]?.run(context);

      expect(moveCardSpy).toHaveBeenCalledWith(job, COLUMNS.readyToApprove);
    });

    it("should run the approval flow", async () => {
      await actions()["approve"]?.run(context);

      expect(packaging.presentForApprovalSpy).toHaveBeenCalledWith(job);
    });

    it("should close the message before the slow work starts", async () => {
      await actions()["approve"]?.run(context);

      expect(telegram.editMessageTextSpy.mock.invocationCallOrder[0]).toBeLessThan(
        packaging.presentForApprovalSpy.mock.invocationCallOrder[0] ?? Infinity
      );
    });

    it("should still work from a tap whose message Telegram did not send back", async () => {
      await actions()["approve"]?.run({ ...context, message: undefined });

      expect(packaging.presentForApprovalSpy).toHaveBeenCalledWith(job);
    });

    it("should edit nothing when there is no message to edit", async () => {
      await actions()["approve"]?.run({ ...context, message: undefined });

      expect(telegram.editMessageTextSpy).not.toHaveBeenCalled();
    });
  });

  describe("decline", () => {
    it("should acknowledge the tap", () => {
      expect(actions()["decline"]?.ack).toBe("Declined");
    });

    it("should archive the card", async () => {
      await actions()["decline"]?.run(context);

      expect(moveCardSpy).toHaveBeenCalledWith(job, COLUMNS.rejected);
    });

    it("should record the job as skipped", async () => {
      await actions()["decline"]?.run(context);

      expect(repository.jobs.setStatus).toHaveBeenCalledWith(7, "skipped");
    });

    it("should say what was declined", async () => {
      await actions()["decline"]?.run(context);

      expect(telegram.editMessageTextSpy.mock.calls[0]?.[2]).toBe(
        "🚫 Declined: Senior Frontend Engineer — Acme"
      );
    });

    it("should not build a package for a declined job", async () => {
      await actions()["decline"]?.run(context);

      expect(packaging.presentForApprovalSpy).not.toHaveBeenCalled();
    });
  });

  describe("done", () => {
    it("should acknowledge the tap", () => {
      expect(actions()["done"]?.ack).toBe("Marked as applied");
    });

    it("should move the card into the applied column", async () => {
      await actions()["done"]?.run(context);

      expect(moveCardSpy).toHaveBeenCalledWith(job, COLUMNS.applied);
    });

    it("should record the application", async () => {
      await actions()["done"]?.run(context);

      expect(repository.jobs.markApplied).toHaveBeenCalledWith(7);
    });

    it("should say what was applied to", async () => {
      await actions()["done"]?.run(context);

      expect(telegram.editMessageTextSpy.mock.calls[0]?.[2]).toBe(
        "✅ Applied: Senior Frontend Engineer — Acme"
      );
    });
  });

  describe("cancel", () => {
    it("should acknowledge the tap by asking for the reason", () => {
      expect(actions()["cancel"]?.ack).toBe("Send the reason");
    });

    it("should arm the next message as the reason", async () => {
      await actions()["cancel"]?.run(context);

      expect(pendingCancel.arm).toHaveBeenCalledWith(7);
    });

    it("should close the message it was tapped on", async () => {
      await actions()["cancel"]?.run(context);

      expect(telegram.editMessageTextSpy.mock.calls[0]?.[2]).toBe(
        "🚫 Cancelling: Senior Frontend Engineer — Acme"
      );
    });

    it("should ask the question in the chat, where the answer will be typed", async () => {
      await actions()["cancel"]?.run(context);

      expect(telegram.textSent()).toBe(
        'Why are you cancelling "Senior Frontend Engineer — Acme"? Send the reason in one message.'
      );
    });

    it("should move no card until the reason arrives", async () => {
      await actions()["cancel"]?.run(context);

      expect(moveCardSpy).not.toHaveBeenCalled();
    });
  });
});
