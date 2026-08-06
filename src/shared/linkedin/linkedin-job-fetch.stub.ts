import { vi } from "vitest";


type LinkedInJobFetchModule = typeof import("#shared/linkedin/linkedin-job-fetch.ts");

export class LinkedInJobFetchStub {
  public fetchLinkedInJobSpy = vi.fn<LinkedInJobFetchModule["fetchLinkedInJob"]>();

  public readonly module: LinkedInJobFetchModule;

  public constructor() {
    this.fetchLinkedInJobSpy.mockResolvedValue(null);

    this.module = {
      fetchLinkedInJob: (jobId) => this.fetchLinkedInJobSpy(jobId),
    };
  }

  public idsFetched(): string[] {
    return this.fetchLinkedInJobSpy.mock.calls.map(([jobId]) => jobId);
  }
}
