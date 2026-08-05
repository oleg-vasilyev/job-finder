// How often the background checks run.
const BOARD_INTERVAL_MS = 60 * 1000;
const MAIL_INTERVAL_MS = 20 * 60 * 1000;
const PIPELINE_INTERVAL_MS = 2 * 60 * 60 * 1000;

// Don't search the moment the bot starts: a crash-restart loop would otherwise
// launch a run every time. Wait a couple of minutes instead.
const PIPELINE_FIRST_RUN_DELAY_MS = 2 * 60 * 1000;

// When each background check last ran. The daily report is not here: it decides
// for itself, against the calendar rather than an interval.
export interface CheckSchedule {
  board: number;
  mail: number;
  pipeline: number;
}

export interface DueChecks {
  board: boolean;
  mail: boolean;
  pipeline: boolean;
}

// The first pipeline run is dated so that it comes due after the start delay
// rather than immediately.
export function startingSchedule(now: number): CheckSchedule {
  return {
    board: 0,
    mail: 0,
    pipeline: now - PIPELINE_INTERVAL_MS + PIPELINE_FIRST_RUN_DELAY_MS,
  };
}

export function dueChecks(schedule: CheckSchedule, now: number): DueChecks {
  return {
    board: now - schedule.board > BOARD_INTERVAL_MS,
    mail: now - schedule.mail > MAIL_INTERVAL_MS,
    pipeline: now - schedule.pipeline > PIPELINE_INTERVAL_MS,
  };
}
