export interface PendingCancel {
  arm(jobId: number): void;
  take(): number | null;
  readonly isArmed: boolean;
}

export function createPendingCancel(): PendingCancel {
  let pendingJobId: number | null = null;

  return {
    arm(jobId: number): void {
      pendingJobId = jobId;
    },

    take(): number | null {
      const jobId = pendingJobId;
      pendingJobId = null;

      return jobId;
    },

    get isArmed(): boolean {
      return pendingJobId !== null;
    },
  };
}
