import type { CallbackAction } from "#shared/telegram/callback-actions.ts";


const SEPARATOR = ":";

export interface CallbackData {
  action: string;
  jobId: number;
}

export function encodeCallbackData(action: CallbackAction, jobId: number): string {
  return `${action}${SEPARATOR}${jobId}`;
}

export function decodeCallbackData(data: string | undefined): CallbackData | null {
  const [action, jobIdPart] = (data ?? "").split(SEPARATOR);
  if (!action || !jobIdPart) {
    return null;
  }

  const jobId = Number(jobIdPart);

  return Number.isInteger(jobId) ? { action, jobId } : null;
}
