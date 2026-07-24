// When the user clicks "Cancel" on an approval card, the next plain-text
// message they send is the cancellation reason. This holds the job it's for.
let pendingJobId: number | null = null;

export const pendingCancel = {
  arm(jobId: number): void {
    pendingJobId = jobId;
  },

  // Return the armed job id (if any) and clear it.
  take(): number | null {
    const jobId = pendingJobId;
    pendingJobId = null;
    return jobId;
  },

  get isArmed(): boolean {
    return pendingJobId !== null;
  },
};
