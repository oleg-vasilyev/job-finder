const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

const PIPELINE_FIRST_RUN_DELAY_MS = 2 * MS_PER_MINUTE;


export interface CheckIntervals {
  boardMinutes: number;
  mailMinutes: number;
  pipelineHours: number;
}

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

export function startingSchedule(now: number, intervals: CheckIntervals): CheckSchedule {
  return {
    board: 0,
    mail: 0,
    pipeline: now - intervals.pipelineHours * MS_PER_HOUR + PIPELINE_FIRST_RUN_DELAY_MS,
  };
}

export function dueChecks(
  schedule: CheckSchedule,
  now: number,
  intervals: CheckIntervals
): DueChecks {
  return {
    board: now - schedule.board > intervals.boardMinutes * MS_PER_MINUTE,
    mail: now - schedule.mail > intervals.mailMinutes * MS_PER_MINUTE,
    pipeline: now - schedule.pipeline > intervals.pipelineHours * MS_PER_HOUR,
  };
}
