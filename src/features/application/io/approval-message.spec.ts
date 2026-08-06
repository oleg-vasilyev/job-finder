import { beforeEach, describe, expect, it, vi } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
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

const job = (fields: Partial<JobRecord> = {}): JobRecord => ({
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "",
  salary: "",
  tags: "",
  posted_at: null,
  found_at: "2026-08-01",
  status: JobStatus.OnBoard,
  score: 82,
  score_json: null,
  trello_card_id: "card-1",
  package_dir: "/packages/7-acme",
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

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
