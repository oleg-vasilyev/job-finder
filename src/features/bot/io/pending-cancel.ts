// When the user clicks "Cancel" on an approval card, the next plain-text
// message they send is the cancellation reason. This holds the job it is for —
// built by the composition root rather than kept at module scope, so two
// listeners in one process could not share one another's half-finished answer.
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
