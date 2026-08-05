import { vi } from "vitest";
import type {
  BotStateRepository,
  JobsRepository,
  MailRepository,
  RunsRepository,
} from "#shared/repository/repository-contract.ts";


type RepositoryModule = typeof import("#shared/repository/repository-instance.ts");

const NOTHING = 0;

// Every method is a spy with a harmless default, so a spec only has to say what
// it cares about. Features code against the contract, so this is the seam every
// feature spec mocks.
export class RepositoryStub {
  public readonly jobs = {
    byId: vi.fn<JobsRepository["byId"]>(),
    findByUrl: vi.fn<JobsRepository["findByUrl"]>(),
    latestIdByUrl: vi.fn<JobsRepository["latestIdByUrl"]>(),
    existsFromLinkedIn: vi.fn<JobsRepository["existsFromLinkedIn"]>(),
    unscored: vi.fn<JobsRepository["unscored"]>(),
    scorableById: vi.fn<JobsRepository["scorableById"]>(),
    scoreJson: vi.fn<JobsRepository["scoreJson"]>(),
    readyForBoard: vi.fn<JobsRepository["readyForBoard"]>(),
    readyForPackaging: vi.fn<JobsRepository["readyForPackaging"]>(),
    needingDescription: vi.fn<JobsRepository["needingDescription"]>(),
    activeApplications: vi.fn<JobsRepository["activeApplications"]>(),
    byCardIds: vi.fn<JobsRepository["byCardIds"]>(),
    countOnBoard: vi.fn<JobsRepository["countOnBoard"]>(),
    awaitingApprovalByCard: vi.fn<JobsRepository["awaitingApprovalByCard"]>(),
    onBoard: vi.fn<JobsRepository["onBoard"]>(),
    archived: vi.fn<JobsRepository["archived"]>(),
    countsByStatus: vi.fn<JobsRepository["countsByStatus"]>(),
    insert: vi.fn<JobsRepository["insert"]>(),
    saveScore: vi.fn<JobsRepository["saveScore"]>(),
    saveDescription: vi.fn<JobsRepository["saveDescription"]>(),
    savePackageDir: vi.fn<JobsRepository["savePackageDir"]>(),
    attachCard: vi.fn<JobsRepository["attachCard"]>(),
    setStatus: vi.fn<JobsRepository["setStatus"]>(),
    markApplied: vi.fn<JobsRepository["markApplied"]>(),
    markApprovalNotified: vi.fn<JobsRepository["markApprovalNotified"]>(),
    clearApprovalFlagExcept: vi.fn<JobsRepository["clearApprovalFlagExcept"]>(),
  } satisfies Record<keyof JobsRepository, unknown>;

  public readonly runs = {
    record: vi.fn<RunsRepository["record"]>(),
    totalsSince: vi.fn<RunsRepository["totalsSince"]>(),
  } satisfies Record<keyof RunsRepository, unknown>;

  public readonly botState = {
    get: vi.fn<BotStateRepository["get"]>(),
    set: vi.fn<BotStateRepository["set"]>(),
  } satisfies Record<keyof BotStateRepository, unknown>;

  public readonly mail = {
    wasProcessed: vi.fn<MailRepository["wasProcessed"]>(),
    markProcessed: vi.fn<MailRepository["markProcessed"]>(),
  } satisfies Record<keyof MailRepository, unknown>;

  public readonly module: RepositoryModule;

  public constructor() {
    this.jobs.unscored.mockReturnValue([]);
    this.jobs.readyForBoard.mockReturnValue([]);
    this.jobs.readyForPackaging.mockReturnValue([]);
    this.jobs.needingDescription.mockReturnValue([]);
    this.jobs.activeApplications.mockReturnValue([]);
    this.jobs.byCardIds.mockReturnValue([]);
    this.jobs.onBoard.mockReturnValue([]);
    this.jobs.archived.mockReturnValue([]);
    this.jobs.countsByStatus.mockReturnValue([]);
    this.jobs.countOnBoard.mockReturnValue(NOTHING);
    this.jobs.existsFromLinkedIn.mockReturnValue(false);
    this.jobs.insert.mockReturnValue(true);
    this.runs.totalsSince.mockReturnValue({
      passes: NOTHING,
      fetched: NOTHING,
      relevant: NOTHING,
      added: NOTHING,
      boarded: NOTHING,
    });

    this.module = {
      jobs: this.jobs,
      runs: this.runs,
      botState: this.botState,
      mail: this.mail,
    };
  }
}
