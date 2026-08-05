import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import { SleepStub } from "#shared/timing/sleep.stub.ts";
import type { MailItem } from "#mail/domain/mail-item.ts";
import type { RawJob } from "#shared/jobs/job-types.ts";


const ALERT_JOB_LIMIT = 12;
const ALERT_THROTTLE_MIN_MS = 3000;
const ALERT_THROTTLE_MAX_MS = 5000;

const configuration = new ConfigInstanceStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();
const sleeping = new SleepStub();

const fetchLinkedInJobSpy = vi.fn();
const passesTitleFilterSpy = vi.fn();
const alertJobIdsSpy = vi.fn();

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#shared/timing/sleep.ts", () => sleeping.module);

vi.mock("#shared/linkedin/linkedin-job-fetch.ts", () => ({
  fetchLinkedInJob: (jobId: string) => fetchLinkedInJobSpy(jobId),
}));

vi.mock("#shared/title-filter/title-filter.ts", () => ({
  passesTitleFilter: (text: string, filter: unknown) => passesTitleFilterSpy(text, filter),
}));

vi.mock("#mail/domain/linkedin-alert.ts", () => ({
  alertJobIds: (alerts: unknown) => alertJobIdsSpy(alerts),
}));

const { ingestAlertJobs } = await import("#mail/io/alert-jobs.ts");

const alert: MailItem = {
  messageId: "<a@linkedin.com>",
  from: "jobalerts-noreply@linkedin.com",
  subject: "5 new jobs",
  text: "",
};

const job = (title: string): RawJob => ({
  source: "linkedin-alert",
  sourceId: "4055",
  title,
  company: "Acme",
  url: "https://www.linkedin.com/jobs/view/4055/",
});

describe("ingestAlertJobs()", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();

    alertJobIdsSpy.mockReturnValue(["4055"]);
    repository.jobs.existsFromLinkedIn.mockReturnValue(false);
    repository.jobs.insert.mockReturnValue(true);
    fetchLinkedInJobSpy.mockResolvedValue(job("Senior Frontend Engineer"));
    passesTitleFilterSpy.mockReturnValue(true);
  });

  it("should log under its own scope", async () => {
    vi.resetModules();
    await import("#mail/io/alert-jobs.ts");

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("mailmon");
  });

  it("should read the ids out of the digests it was given", async () => {
    await ingestAlertJobs([alert]);

    expect(alertJobIdsSpy).toHaveBeenCalledWith([alert]);
  });

  it("should count what it added", async () => {
    expect(await ingestAlertJobs([alert])).toBe(1);
  });

  it("should fetch the posting behind each id", async () => {
    await ingestAlertJobs([alert]);

    expect(fetchLinkedInJobSpy).toHaveBeenCalledWith("4055");
  });

  it("should store the posting it fetched", async () => {
    await ingestAlertJobs([alert]);

    expect(repository.jobs.insert).toHaveBeenCalledWith(job("Senior Frontend Engineer"));
  });

  it("should not fetch a posting the database already has", async () => {
    repository.jobs.existsFromLinkedIn.mockReturnValue(true);

    await ingestAlertJobs([alert]);

    expect(fetchLinkedInJobSpy).not.toHaveBeenCalled();
  });

  it("should not wait after a posting it never fetched", async () => {
    repository.jobs.existsFromLinkedIn.mockReturnValue(true);

    await ingestAlertJobs([alert]);

    expect(sleeping.sleepSpy).not.toHaveBeenCalled();
  });

  it("should judge the posting by its title before storing it", async () => {
    await ingestAlertJobs([alert]);

    expect(passesTitleFilterSpy).toHaveBeenCalledWith(
      "Senior Frontend Engineer",
      configuration.config.titleFilter
    );
  });

  it("should not store a posting the title filter rejected", async () => {
    passesTitleFilterSpy.mockReturnValue(false);

    await ingestAlertJobs([alert]);

    expect(repository.jobs.insert).not.toHaveBeenCalled();
  });

  it("should not count a posting the title filter rejected", async () => {
    passesTitleFilterSpy.mockReturnValue(false);

    expect(await ingestAlertJobs([alert])).toBe(0);
  });

  it("should not count a posting the database already knew", async () => {
    repository.jobs.insert.mockReturnValue(false);

    expect(await ingestAlertJobs([alert])).toBe(0);
  });

  it("should not count a posting that has already come down", async () => {
    fetchLinkedInJobSpy.mockResolvedValue(null);

    expect(await ingestAlertJobs([alert])).toBe(0);
  });

  it("should not store a posting that has already come down", async () => {
    fetchLinkedInJobSpy.mockResolvedValue(null);

    await ingestAlertJobs([alert]);

    expect(repository.jobs.insert).not.toHaveBeenCalled();
  });

  it("should carry on to the next posting after a fetch fails", async () => {
    alertJobIdsSpy.mockReturnValue(["1", "2"]);
    fetchLinkedInJobSpy
      .mockRejectedValueOnce(new Error("403 Forbidden"))
      .mockResolvedValueOnce(job("Frontend Lead"));

    expect(await ingestAlertJobs([alert])).toBe(1);
  });

  it("should say which posting failed to fetch, and why", async () => {
    fetchLinkedInJobSpy.mockRejectedValue(new Error("403 Forbidden"));

    await ingestAlertJobs([alert]);

    expect(logger.warnSpy).toHaveBeenCalledWith("alert job 4055 fetch failed: 403 Forbidden");
  });

  it("should still wait after a failed fetch, since the request was made", async () => {
    fetchLinkedInJobSpy.mockRejectedValue(new Error("403 Forbidden"));

    await ingestAlertJobs([alert]);

    expect(sleeping.sleepSpy).toHaveBeenCalledTimes(1);
  });

  it("should ingest at most a dozen postings from one run", async () => {
    alertJobIdsSpy.mockReturnValue(Array.from({ length: 30 }, (_, index) => String(index)));

    await ingestAlertJobs([alert]);

    expect(fetchLinkedInJobSpy).toHaveBeenCalledTimes(ALERT_JOB_LIMIT);
  });

  it("should take the dozen from the front of the digest", async () => {
    alertJobIdsSpy.mockReturnValue(["1", "2", "3"]);

    await ingestAlertJobs([alert]);

    expect(fetchLinkedInJobSpy.mock.calls.map(([id]) => id)).toEqual(["1", "2", "3"]);
  });

  it("should pause between fetches so the run does not read as a scraper", async () => {
    alertJobIdsSpy.mockReturnValue(["1", "2"]);

    await ingestAlertJobs([alert]);

    expect(sleeping.waits()).toHaveLength(2);
  });

  it("should wait at least the base delay", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    await ingestAlertJobs([alert]);

    expect(sleeping.waits()[0]).toBe(ALERT_THROTTLE_MIN_MS);
  });

  it("should never wait longer than the base delay plus the whole jitter", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.9999);

    await ingestAlertJobs([alert]);

    expect(sleeping.waits()[0]).toBeLessThan(ALERT_THROTTLE_MAX_MS);
  });

  it("should scale the jitter, so the wait is not the same every time", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);

    await ingestAlertJobs([alert]);

    expect(sleeping.waits()[0]).toBe(4000);
  });

  it("should say how many jobs a digest brought in", async () => {
    await ingestAlertJobs([alert]);

    expect(logger.infoSpy).toHaveBeenCalledWith("+1 jobs from linkedin alerts");
  });

  it("should stay quiet about a digest that brought nothing in", async () => {
    fetchLinkedInJobSpy.mockResolvedValue(null);

    await ingestAlertJobs([alert]);

    expect(logger.infoSpy).not.toHaveBeenCalled();
  });

  it("should do nothing at all when the digests carry no postings", async () => {
    alertJobIdsSpy.mockReturnValue([]);

    expect(await ingestAlertJobs([alert])).toBe(0);
  });
});
