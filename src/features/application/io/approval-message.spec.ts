import { beforeEach, describe, expect, it, vi } from "vitest";
import { jobRecord } from "#shared/repository/job-record.fixture.ts";
import { TelegramClientStub } from "#shared/telegram/telegram-client.stub.ts";
import { TrelloClientStub } from "#shared/trello/trello-client.stub.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const telegram = new TelegramClientStub();
const trello = new TrelloClientStub();

const approvalCardSpy = vi.fn();

vi.mock("#shared/telegram/telegram-client.ts", () => telegram.module);

vi.mock("#shared/trello/trello-client.ts", () => trello.module);

vi.mock("#application/render/approval-card.ts", () => ({
  approvalCard: (job: unknown, cardUrl: string) => approvalCardSpy(job, cardUrl),
}));

const { sendApprovalCard } = await import("#application/io/approval-message.ts");

const keyboard = [[{ text: "🔗 Job", url: "https://acme.io" }]];

const job = (fields: Partial<JobRecord> = {}): JobRecord =>
  jobRecord({ package_dir: "/packages/7-acme", ...fields });

describe("sendApprovalCard()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    trello.trelloSpy.mockResolvedValue({ shortUrl: "https://trello.com/c/short1" });
    approvalCardSpy.mockReturnValue({ text: "Ready to approve", keyboard });
  });

  it("should say nothing about a job that has no card to point at", async () => {
    await sendApprovalCard(job({ trello_card_id: null }));

    expect(telegram.sendTelegramSpy).not.toHaveBeenCalled();
  });

  it("should not ask Trello about a job with no card", async () => {
    await sendApprovalCard(job({ trello_card_id: null }));

    expect(trello.trelloSpy).not.toHaveBeenCalled();
  });

  it("should read the card it is about to link", async () => {
    await sendApprovalCard(job());

    expect(trello.trelloSpy).toHaveBeenCalledWith("/cards/card-1", "GET", undefined);
  });

  it("should render the card from the job and the short link Trello gave", async () => {
    await sendApprovalCard(job());

    expect(approvalCardSpy).toHaveBeenCalledWith(job(), "https://trello.com/c/short1");
  });

  it("should send the rendered text", async () => {
    await sendApprovalCard(job());

    expect(telegram.textSent()).toBe("Ready to approve");
  });

  it("should send the rendered keyboard as an inline one", async () => {
    await sendApprovalCard(job());

    expect(telegram.sendTelegramSpy.mock.calls[0]?.[1]).toEqual({
      reply_markup: { inline_keyboard: keyboard },
    });
  });
});
