// Keeping the bot alive is the one thing that genuinely differs per OS, so each
// platform implements this and nothing else knows which one it got.
export interface Autostart {
  // What the user will see in their OS: "Windows Task Scheduler", "launchd".
  mechanism: string;
  isInstalled(): boolean;
  install(): void;

  // Up to P5a the job search was a second OS-level task; now the bot schedules
  // it itself. Returns true if such a leftover was found and removed, so the
  // two don't run the pipeline at the same time.
  removeLegacySearchTask(): boolean;
}
