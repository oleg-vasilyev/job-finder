import { beforeEach, describe, expect, it, vi } from "vitest";
import { JobStatus } from "#shared/jobs/job-states.ts";
import { ClaudeCliStub } from "#shared/claude-cli/claude-cli.stub.ts";
import { JsonReplyStub } from "#shared/claude-cli/json-reply.stub.ts";
import { ConfigInstanceStub } from "#shared/config/config-instance.stub.ts";
import { ProfileFileStub } from "#shared/config/profile-file.stub.ts";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const claude = new ClaudeCliStub();
const jsonReply = new JsonReplyStub();
const configuration = new ConfigInstanceStub();
const profile = new ProfileFileStub();
const logger = new LoggerStub();
const repository = new RepositoryStub();

const toCvProfileSpy = vi.fn();
const buildPackagePromptSpy = vi.fn();
const writePackageFolderSpy = vi.fn();
const attachPackageToCardSpy = vi.fn();
const scanAndCommentFormSpy = vi.fn();
const sendApprovalCardSpy = vi.fn();

vi.mock("#shared/claude-cli/claude-cli.ts", () => claude.module);

vi.mock("#shared/claude-cli/json-reply.ts", () => jsonReply.module);

vi.mock("#shared/config/config-instance.ts", () => configuration.module);

vi.mock("#shared/config/profile-file.ts", () => profile.module);

vi.mock("#shared/logging/logger.ts", () => logger.module);

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

vi.mock("#application/domain/cv-profile.ts", () => ({
  toCvProfile: (value: unknown) => toCvProfileSpy(value),
}));

vi.mock("#application/render/package-prompt.ts", () => ({
  buildPackagePrompt: (profileText: string, job: unknown) =>
    buildPackagePromptSpy(profileText, job),
}));

vi.mock("#application/io/package-folder.ts", () => ({
  writePackageFolder: (job: unknown, cvProfile: unknown, tailoring: unknown) =>
    writePackageFolderSpy(job, cvProfile, tailoring),
}));

vi.mock("#application/io/card-attachment.ts", () => ({
  attachPackageToCard: (job: unknown) => attachPackageToCardSpy(job),
}));

vi.mock("#application/io/form-scan.ts", () => ({
  scanAndCommentForm: (job: unknown) => scanAndCommentFormSpy(job),
}));

vi.mock("#application/io/approval-message.ts", () => ({
  sendApprovalCard: (job: unknown) => sendApprovalCardSpy(job),
}));

const loadPackage = async () => {
  vi.resetModules();

  return import("#application/package.ts");
};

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
  package_dir: null,
  applied_at: null,
  approval_notified_at: null,
  ...fields,
});

const packaged = job({ package_dir: "/packages/7-acme" });

const resetAll = (): void => {
  vi.clearAllMocks();

  configuration.config.llm.packageModel = "opus";
  configuration.config.thresholds.prepare = 75;
  profile.requireProfileTextSpy.mockReturnValue("the profile");
  profile.requireProfileDataSpy.mockReturnValue({ identity: {} });
  toCvProfileSpy.mockReturnValue({ identity: { name: "Alex Doe" } });
  buildPackagePromptSpy.mockReturnValue("the prompt");
  claude.askClaudeSpy.mockReturnValue("{}");
  jsonReply.parseJsonReplySpy.mockReturnValue({ cover_letter: "Dear Acme," });
  writePackageFolderSpy.mockReturnValue("/packages/7-acme");
  attachPackageToCardSpy.mockResolvedValue(undefined);
  scanAndCommentFormSpy.mockResolvedValue(undefined);
  sendApprovalCardSpy.mockResolvedValue(undefined);
  repository.jobs.byId.mockReturnValue(packaged);
  repository.jobs.readyForPackaging.mockReturnValue([]);
};

describe("makePackage()", () => {
  beforeEach(resetAll);

  it("should log under its own scope", async () => {
    await loadPackage();

    expect(logger.createLoggerSpy).toHaveBeenCalledWith("package");
  });

  it("should say which job it is preparing, so a long run can be followed", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(logger.infoSpy).toHaveBeenCalledWith(
      "generating for #7 Senior Frontend Engineer — Acme"
    );
  });

  it("should say where the package landed", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(logger.infoSpy).toHaveBeenCalledWith("done → /packages/7-acme");
  });

  it("should read the profile as a tree for the CV", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(toCvProfileSpy).toHaveBeenCalledWith({ identity: {} });
  });

  it("should refuse a broken profile before spending a model call", async () => {
    toCvProfileSpy.mockImplementation(() => {
      throw new Error("profile.yaml is missing identity.name");
    });

    const { makePackage } = await loadPackage();

    await expect(makePackage(job())).rejects.toThrow("profile.yaml is missing identity.name");
    expect(claude.askClaudeSpy).not.toHaveBeenCalled();
  });

  it("should build the prompt from the profile text and the job", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(buildPackagePromptSpy).toHaveBeenCalledWith("the profile", job());
  });

  it("should send the built prompt to the model", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(claude.promptGiven()).toBe("the prompt");
  });

  it("should tailor with the packaging model, not the cheaper scorer", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(claude.modelGiven()).toBe("opus");
  });

  it("should parse the model's reply rather than read it directly", async () => {
    claude.askClaudeSpy.mockReturnValue("```json\n{}\n```");

    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(jsonReply.parseJsonReplySpy).toHaveBeenCalledWith("```json\n{}\n```");
  });

  it("should write the folder from the job, the profile and the tailoring", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(writePackageFolderSpy).toHaveBeenCalledWith(
      job(),
      { identity: { name: "Alex Doe" } },
      {
        language: "en",
        headline: "",
        summary: "",
        skills: {},
        experience: [],
        cover_letter: "Dear Acme,",
        form_answers: {},
      }
    );
  });

  it("should record where the package was written, so a restart finds it", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(repository.jobs.savePackageDir).toHaveBeenCalledWith(7, "/packages/7-acme");
  });

  it("should attach the package to the card knowing where it is", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(attachPackageToCardSpy).toHaveBeenCalledWith(packaged);
  });

  it("should answer with the folder it wrote", async () => {
    const { makePackage } = await loadPackage();

    expect(await makePackage(job())).toBe("/packages/7-acme");
  });

  it("should not notify anyone — presentForApproval owns that", async () => {
    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(sendApprovalCardSpy).not.toHaveBeenCalled();
  });

  it("should not record the folder when the card refused the attachment", async () => {
    attachPackageToCardSpy.mockRejectedValue(new Error("HTTP 413 for Trello attach cv.pdf"));

    const { makePackage } = await loadPackage();
    await expect(makePackage(job())).rejects.toThrow("413");

    expect(repository.jobs.savePackageDir).not.toHaveBeenCalled();
  });

  it("should attach before recording, so a refused attach is retried whole", async () => {
    const order: string[] = [];
    attachPackageToCardSpy.mockImplementation(() => {
      order.push("attach");

      return Promise.resolve(undefined);
    });
    repository.jobs.savePackageDir.mockImplementation(() => {
      order.push("record");
    });

    const { makePackage } = await loadPackage();
    await makePackage(job());

    expect(order).toEqual(["attach", "record"]);
  });
});

describe("presentForApproval()", () => {
  beforeEach(resetAll);

  it("should build a package for a job that has none", async () => {
    const { presentForApproval } = await loadPackage();
    await presentForApproval(job());

    expect(writePackageFolderSpy).toHaveBeenCalledTimes(1);
  });

  it("should re-read the job after building, so the later steps see the package", async () => {
    const { presentForApproval } = await loadPackage();
    await presentForApproval(job());

    expect(scanAndCommentFormSpy).toHaveBeenCalledWith(packaged);
  });

  it("should not rebuild a package that already exists", async () => {
    const { presentForApproval } = await loadPackage();
    await presentForApproval(packaged);

    expect(writePackageFolderSpy).not.toHaveBeenCalled();
  });

  it("should scan the apply form", async () => {
    const { presentForApproval } = await loadPackage();
    await presentForApproval(packaged);

    expect(scanAndCommentFormSpy).toHaveBeenCalledWith(packaged);
  });

  it("should send the approval card", async () => {
    const { presentForApproval } = await loadPackage();
    await presentForApproval(packaged);

    expect(sendApprovalCardSpy).toHaveBeenCalledWith(packaged);
  });

  it("should scan the form before sending the card, since the card says it is on there", async () => {
    const order: string[] = [];
    scanAndCommentFormSpy.mockImplementation(() => {
      order.push("scan");

      return Promise.resolve();
    });
    sendApprovalCardSpy.mockImplementation(() => {
      order.push("send");

      return Promise.resolve();
    });

    const { presentForApproval } = await loadPackage();
    await presentForApproval(packaged);

    expect(order).toEqual(["scan", "send"]);
  });

  it("should record that the job was put up for approval", async () => {
    const { presentForApproval } = await loadPackage();
    await presentForApproval(packaged);

    expect(repository.jobs.markApprovalNotified).toHaveBeenCalledWith(7);
  });

  it("should not mark a job whose card never went out", async () => {
    sendApprovalCardSpy.mockRejectedValue(new Error("telegram is down"));

    const { presentForApproval } = await loadPackage();

    await expect(presentForApproval(packaged)).rejects.toThrow("telegram is down");
    expect(repository.jobs.markApprovalNotified).not.toHaveBeenCalled();
  });
});

describe("makePackages()", () => {
  beforeEach(resetAll);

  it("should ask for the jobs that clear the preparation threshold", async () => {
    const { makePackages } = await loadPackage();
    await makePackages();

    expect(repository.jobs.readyForPackaging).toHaveBeenCalledWith(75);
  });

  it("should package nothing when nothing clears it", async () => {
    const { makePackages } = await loadPackage();

    expect(await makePackages()).toEqual({ made: 0, failed: 0 });
  });

  it("should say why it packaged nothing, naming the threshold", async () => {
    const { makePackages } = await loadPackage();
    await makePackages();

    expect(logger.infoSpy).toHaveBeenCalledWith(
      "nothing to package — no job on the board scores 75 or more"
    );
  });

  it("should present every job that qualifies", async () => {
    repository.jobs.readyForPackaging.mockReturnValue([packaged, { ...packaged, id: 8 }]);

    const { makePackages } = await loadPackage();
    await makePackages();

    expect(sendApprovalCardSpy).toHaveBeenCalledTimes(2);
  });

  it("should count the jobs it got in front of the candidate", async () => {
    repository.jobs.readyForPackaging.mockReturnValue([packaged, { ...packaged, id: 8 }]);

    const { makePackages } = await loadPackage();

    expect(await makePackages()).toEqual({ made: 2, failed: 0 });
  });

  it("should carry on to the next job after one fails", async () => {
    repository.jobs.readyForPackaging.mockReturnValue([packaged, { ...packaged, id: 8 }]);
    scanAndCommentFormSpy.mockRejectedValueOnce(new Error("chrome is missing"));

    const { makePackages } = await loadPackage();

    expect(await makePackages()).toEqual({ made: 1, failed: 1 });
  });

  it("should count every job it lost, so the pass can end non-zero", async () => {
    repository.jobs.readyForPackaging.mockReturnValue([packaged, { ...packaged, id: 8 }]);
    scanAndCommentFormSpy.mockRejectedValue(new Error("chrome is missing"));

    const { makePackages } = await loadPackage();

    expect(await makePackages()).toEqual({ made: 0, failed: 2 });
  });

  it("should log which job failed and why", async () => {
    repository.jobs.readyForPackaging.mockReturnValue([packaged]);
    scanAndCommentFormSpy.mockRejectedValue(new Error("chrome is missing"));

    const { makePackages } = await loadPackage();
    await makePackages();

    expect(logger.errorSpy).toHaveBeenCalledWith("#7 failed — chrome is missing");
  });

  it("should not package anything merely because the module was imported", async () => {
    await loadPackage();

    expect(repository.jobs.readyForPackaging).not.toHaveBeenCalled();
  });
});
