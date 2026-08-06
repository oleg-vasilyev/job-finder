import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import { ImapFlowStub } from "#mail/io/imapflow.stub.ts";


const IMAP_RETRY_DELAY_MS = 5000;
const MAX_MAILS_PER_RUN = 25;
const MAIL_TEXT_CHARS = 3000;
const MAIL_HTML_CHARS = 200000;

const imap = new ImapFlowStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();
const sleeping = new SleepStub();

const simpleParserSpy = vi.fn();

vi.mock("imapflow", () => imap.module);

vi.mock("mailparser", () => ({ simpleParser: (source: unknown) => simpleParserSpy(source) }));

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/timing/sleep.ts", () => sleeping.module);

const { readUnseenMail } = await import("#mail/io/inbox.ts");

const AUTH = { user: "someone@gmail.com", pass: "app-password" };

const parsed = (fields: Record<string, unknown> = {}): Record<string, unknown> => ({
  messageId: "<a@acme.com>",
  from: { text: "Jane Doe <jane@acme.com>" },
  subject: "Your application to Acme",
  text: "We would like to talk.",
  ...fields,
});

describe("readUnseenMail()", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    imap.reset();
    sleeping.sleepSpy.mockResolvedValue(undefined);
    simpleParserSpy.mockResolvedValue(parsed());
    repository.mail.wasProcessed.mockReturnValue(false);
  });

  it("should connect to Gmail over IMAP", async () => {
    await readUnseenMail(AUTH);

    expect(imap.optionsGiven[0]).toMatchObject({ host: "imap.gmail.com", port: 993, secure: true });
  });

  it("should connect with the credentials it was given", async () => {
    await readUnseenMail(AUTH);

    expect(imap.optionsGiven[0]).toMatchObject({ auth: AUTH });
  });

  it("should give every wait a timeout, since this runs inside the poll loop", async () => {
    await readUnseenMail(AUTH);

    expect(imap.optionsGiven[0]).toMatchObject({
      connectionTimeout: 20000,
      greetingTimeout: 20000,
      socketTimeout: 60000,
    });
  });

  it("should keep the client's own logging off, since ours is the log that is read", async () => {
    await readUnseenMail(AUTH);

    expect(imap.optionsGiven[0]).toMatchObject({ logger: false });
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#mail/io/inbox.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("mailmon");
  });

  it("should listen for an error before making any call on the client", async () => {
    await readUnseenMail(AUTH);

    expect(imap.onSpy.mock.invocationCallOrder[0]).toBeLessThan(
      imap.connectSpy.mock.invocationCallOrder[0] ?? Infinity
    );
  });

  it("should log a socket error rather than let it crash the process", async () => {
    await readUnseenMail(AUTH);
    imap.errorHandler()?.(new Error("socket hang up"));

    expect(logger.warnSpy).toHaveBeenCalledWith("imap connection error — socket hang up");
  });

  it("should take the mailbox lock before reading", async () => {
    await readUnseenMail(AUTH);

    expect(imap.getMailboxLockSpy).toHaveBeenCalledWith("INBOX");
  });

  it("should release the lock when it is done", async () => {
    await readUnseenMail(AUTH);

    expect(imap.releaseSpy).toHaveBeenCalledTimes(1);
  });

  it("should log out of a live connection", async () => {
    await readUnseenMail(AUTH);

    expect(imap.logoutSpy).toHaveBeenCalledTimes(1);
  });

  it("should not speak IMAP to a connection that is already gone", async () => {
    imap.usable = false;

    await readUnseenMail(AUTH);

    expect(imap.logoutSpy).not.toHaveBeenCalled();
  });

  it("should close the socket even when the connection was already gone", async () => {
    imap.usable = false;

    await readUnseenMail(AUTH);

    expect(imap.closeSpy).toHaveBeenCalledTimes(1);
  });

  it("should close the socket after a failed connect, which used to leak it", async () => {
    imap.connectSpy.mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(readUnseenMail(AUTH)).rejects.toThrow("ECONNREFUSED");
    expect(imap.closeSpy).toHaveBeenCalledTimes(2);
  });

  it("should try again after a failed connect", async () => {
    imap.connectSpy.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await readUnseenMail(AUTH);

    expect(imap.clients).toBe(2);
  });

  it("should wait before trying again", async () => {
    imap.connectSpy.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await readUnseenMail(AUTH);

    expect(sleeping.waits()).toEqual([IMAP_RETRY_DELAY_MS]);
  });

  it("should not wait after the last attempt", async () => {
    imap.connectSpy.mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(readUnseenMail(AUTH)).rejects.toThrow();
    expect(sleeping.waits()).toEqual([IMAP_RETRY_DELAY_MS]);
  });

  it("should give up after two attempts, carrying the last failure", async () => {
    imap.connectSpy
      .mockRejectedValueOnce(new Error("first"))
      .mockRejectedValueOnce(new Error("second"));

    await expect(readUnseenMail(AUTH)).rejects.toThrow("second");
  });

  it("should say which attempt failed, and why", async () => {
    imap.connectSpy.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await readUnseenMail(AUTH);

    expect(logger.warnSpy).toHaveBeenCalledWith("imap attempt 1/2 failed — ECONNREFUSED");
  });

  it("should not try again once a read has succeeded", async () => {
    await readUnseenMail(AUTH);

    expect(imap.clients).toBe(1);
  });

  it("should search for mail it has not seen", async () => {
    await readUnseenMail(AUTH);

    expect(imap.searchSpy.mock.calls[0]?.[0]).toMatchObject({ seen: false });
  });

  it("should search back three days rather than the whole mailbox", async () => {
    const before = Date.now();

    await readUnseenMail(AUTH);

    const query = imap.searchSpy.mock.calls[0]?.[0] as { since: Date };
    const daysBack = (before - query.since.getTime()) / (24 * 60 * 60 * 1000);

    expect(Math.round(daysBack)).toBe(3);
  });

  it("should survive a search that answers with nothing at all", async () => {
    imap.searchSpy.mockResolvedValue(false);

    expect(await readUnseenMail(AUTH)).toEqual([]);
  });

  it("should fetch nothing when the search answered with nothing at all", async () => {
    imap.searchSpy.mockResolvedValue(false);

    await readUnseenMail(AUTH);

    expect(imap.fetchOneSpy).not.toHaveBeenCalled();
  });

  it("should read the newest message first when the search returns more than a run's worth", async () => {
    imap.searchSpy.mockResolvedValue(Array.from({ length: 40 }, (_, index) => index));
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });

    await readUnseenMail(AUTH);

    expect(imap.fetchOneSpy.mock.calls[0]?.[0]).toBe(39);
  });

  it("should hand the run's worth back oldest first, which is the order they arrived", async () => {
    imap.searchSpy.mockResolvedValue([1, 2, 3]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockImplementation(() =>
      Promise.resolve(parsed({ messageId: `<${String(imap.fetchOneSpy.mock.calls.length)}@acme>` }))
    );

    const items = await readUnseenMail(AUTH);

    expect(items.map((item) => item.messageId)).toEqual(["<3@acme>", "<2@acme>", "<1@acme>"]);
  });

  it("should count only mail it keeps against the cap, or processed mail crowds out new", async () => {
    imap.searchSpy.mockResolvedValue(Array.from({ length: 40 }, (_, index) => index));
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    repository.mail.wasProcessed.mockImplementation(
      () => imap.fetchOneSpy.mock.calls.length % 2 === 0
    );

    const items = await readUnseenMail(AUTH);

    expect(items).toHaveLength(20);
  });

  it("should search by uid, so the key a message with no id falls back to cannot shift", async () => {
    await readUnseenMail(AUTH);

    expect(imap.searchSpy.mock.calls[0]?.[1]).toEqual({ uid: true });
  });

  it("should fetch by uid too, or the number it searched by would mean something else", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });

    await readUnseenMail(AUTH);

    expect(imap.fetchOneSpy.mock.calls[0]?.[2]).toEqual({ uid: true });
  });

  it("should read no more than a run's worth", async () => {
    imap.searchSpy.mockResolvedValue(Array.from({ length: 40 }, (_, index) => index));
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });

    await readUnseenMail(AUTH);

    expect(imap.fetchOneSpy).toHaveBeenCalledTimes(MAX_MAILS_PER_RUN);
  });

  it("should ask for the raw message, which is what the parser needs", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });

    await readUnseenMail(AUTH);

    expect(imap.fetchOneSpy).toHaveBeenCalledWith(7, { source: true }, { uid: true });
  });

  it("should parse the raw message it fetched", async () => {
    const source = Buffer.from("raw");
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source });

    await readUnseenMail(AUTH);

    expect(simpleParserSpy).toHaveBeenCalledWith(source);
  });

  it("should hand back the message as the classifier reads it", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });

    expect(await readUnseenMail(AUTH)).toEqual([
      {
        messageId: "<a@acme.com>",
        from: "Jane Doe <jane@acme.com>",
        subject: "Your application to Acme",
        text: "We would like to talk.",
        html: undefined,
      },
    ]);
  });

  it("should keep the HTML part when the message carries one", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockResolvedValue(parsed({ html: "<p>hi</p>" }));

    const [item] = await readUnseenMail(AUTH);

    expect(item?.html).toBe("<p>hi</p>");
  });

  it("should ignore an HTML part the parser could not produce", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockResolvedValue(parsed({ html: false }));

    const [item] = await readUnseenMail(AUTH);

    expect(item?.html).toBeUndefined();
  });

  it("should cut a long body, so one newsletter cannot swamp a run", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockResolvedValue(parsed({ text: "x".repeat(9000) }));

    const [item] = await readUnseenMail(AUTH);

    expect(item?.text).toHaveLength(MAIL_TEXT_CHARS);
  });

  it("should cut a long HTML part too", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockResolvedValue(parsed({ html: "y".repeat(MAIL_HTML_CHARS + 1000) }));

    const [item] = await readUnseenMail(AUTH);

    expect(item?.html).toHaveLength(MAIL_HTML_CHARS);
  });

  it("should fall back to the uid when the message carries no id of its own", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockResolvedValue(parsed({ messageId: undefined }));

    const [item] = await readUnseenMail(AUTH);

    expect(item?.messageId).toBe("uid-7");
  });

  it("should read an empty sender as empty rather than crash on it", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    simpleParserSpy.mockResolvedValue(parsed({ from: undefined, subject: undefined, text: undefined }));

    const [item] = await readUnseenMail(AUTH);

    expect(item).toMatchObject({ from: "", subject: "", text: "" });
  });

  it("should skip a message it has already acted on", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });
    repository.mail.wasProcessed.mockReturnValue(true);

    expect(await readUnseenMail(AUTH)).toEqual([]);
  });

  it("should ask about the message id it just parsed", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: Buffer.from("raw") });

    await readUnseenMail(AUTH);

    expect(repository.mail.wasProcessed).toHaveBeenCalledWith("<a@acme.com>");
  });

  it("should skip a message the server could not hand over", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue(null);

    expect(await readUnseenMail(AUTH)).toEqual([]);
  });

  it("should skip a message that arrived without a body", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue({ source: undefined });

    expect(await readUnseenMail(AUTH)).toEqual([]);
  });

  it("should not parse a message it could not fetch", async () => {
    imap.searchSpy.mockResolvedValue([7]);
    imap.fetchOneSpy.mockResolvedValue(null);

    await readUnseenMail(AUTH);

    expect(simpleParserSpy).not.toHaveBeenCalled();
  });
});
