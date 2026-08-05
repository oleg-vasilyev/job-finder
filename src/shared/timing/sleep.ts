// Waiting is a dependency like any other: behind a function, a spec can say how
// long a throttle waited without waiting for it.
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
