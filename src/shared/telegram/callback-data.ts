// A button's `callback_data` is capped at 64 bytes by the Bot API and comes
// back as an opaque string, so the whole payload is an action and the job it is
// about. Encoding and decoding live together: a change to one that misses the
// other makes every old button in the chat history answer "not found".
const SEPARATOR = ":";

export interface CallbackData {
  action: string;
  jobId: number;
}

export function encodeCallbackData(action: string, jobId: number): string {
  return `${action}${SEPARATOR}${jobId}`;
}

// A button pressed from an old message, a payload Telegram truncated, or a
// callback with no data at all — all of them arrive here, and all mean the same
// thing to the caller: there is nothing to act on.
export function decodeCallbackData(data: string | undefined): CallbackData | null {
  const [action, jobIdPart] = (data ?? "").split(SEPARATOR);
  if (!action || !jobIdPart) {
    return null;
  }

  const jobId = Number(jobIdPart);

  return Number.isInteger(jobId) ? { action, jobId } : null;
}
