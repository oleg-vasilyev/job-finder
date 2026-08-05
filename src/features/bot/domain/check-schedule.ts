const BOARD_INTERVAL_MS = 60 * 1000;
const MAIL_INTERVAL_MS = 20 * 60 * 1000;
const PIPELINE_INTERVAL_MS = 2 * 60 * 60 * 1000;

const PIPELINE_FIRST_RUN_DELAY_MS = 2 * 60 * 1000;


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
