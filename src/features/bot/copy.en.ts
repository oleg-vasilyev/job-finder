export const copy = {
  closedComment: "Job pulled by the employer (posting removed from the ATS).",
  commandAdd: "Add a job by URL",
  commandReview: "Cards awaiting review (Approve / Decline)",
  commandHelp: "Show commands",

  help: [
    "Commands:",
    "/add <url> — add a job manually (or just send a link)",
    "/review — show cards awaiting review, with Approve / Decline buttons",
    "/help — this message",
    "",
    "Approve → builds the package and sends it here to apply.",
    "On the approval card: ✅ Applied, or 🚫 Cancel (I'll ask for a reason).",
  ].join("\n"),

  addNeedsUrl: [
    "Send me the link to the job posting — either /add <url> or just the link on its own.",
    "",
    "It works with LinkedIn, Greenhouse, Lever and Ashby postings, and it will try to read any other page.",
  ].join("\n"),

  textFailed: (reason: string) => `Failed: ${reason}`,
  actionFailed: (reason: string) => `Error: ${reason}`,
  jobNotFound: "Job not found",

  ackApprove: "Approving…",
  ackDecline: "Declined",
  ackDone: "Marked as applied",
  ackCancel: "Send the reason",

  approved: (label: string) => `✅ Approved: ${label}\nPreparing the package…`,
  declined: (label: string) => `🚫 Declined: ${label}`,
  applied: (label: string) => `✅ Applied: ${label}`,
  cancelling: (label: string) => `🚫 Cancelling: ${label}`,
  askCancelReason: (label: string) =>
    `Why are you cancelling "${label}"? Send the reason in one message.`,
  jobLabel: (title: string, company: string) => `${title} — ${company}`,

  alreadyTracked: (id: string, title: string, company: string, status: string) =>
    `Already in the pipeline: #${id} ${title} — ${company} (status: ${status})`,
  fetching: "Fetching the job description…",
  unparseable: "Couldn't parse the page — send a direct link to the job posting.",
  duplicate: (title: string, company: string) =>
    `Looks like this job is already tracked: ${title} — ${company}`,
  insertedButMissing: "Inserted but not found in the DB — odd, check the logs.",
  found: (title: string, company: string, place: string) =>
    `Found: ${title} — ${company}${place}. Scoring…`,
  place: (location: string) => ` (${location})`,
  noPlace: "",
  scored: (score: string, summary: string, flags: string) =>
    `Score ${score}. ${summary}${flags}\n\nBuilding the package…`,
  redFlags: (flags: string) => `\nRed flags: ${flags}`,
  listSeparator: ", ",
  noRedFlags: "",
  noSummary: "",

  reviewEmpty: (column: string) => `"${column}" is empty.`,
  reviewCount: (count: string, column: string) => `${count} card(s) in "${column}":`,
  reviewCard: (score: string, title: string, company: string, place: string, summary: string) =>
    `[${score}] ${title} — ${company}${place}\n${summary}`,
  reviewPlace: (location: string) => `\n📍 ${location}`,
  buttonJob: "🔗 Job",
  buttonApprove: "✅ Approve",
  buttonDecline: "🚫 Decline",

  missingJob: (id: string) => `Job #${id} not found.`,
  cancelComment: (reason: string) => `**Cancelled** — ${reason}`,
  cancelled: (title: string, company: string) =>
    `Cancelled ${title} — ${company}. Reason saved to the card.`,

  dragged: (column: string, title: string, company: string) =>
    `Dragged into "${column}": ${title} — ${company}. Preparing…`,
  couldNotPrepare: (id: string, reason: string, column: string) =>
    [
      `Couldn't prepare #${id}: ${reason}`,
      "",
      `Drag the card out of "${column}" and back in to try again.`,
    ].join("\n"),

  checkNeedsYou: (name: string, reason: string) =>
    `${name} is failing:\n${reason}\n\nThis one needs you — the bot can't fix it by retrying.`,
  checkOutage: (name: string, minutes: string, reason: string) =>
    `${name} has been failing for ${minutes} min:\n${reason}\n\nProbably the network. Nothing to do if it comes back on its own.`,

  pipelineStopped: (reason: string) =>
    `The job search stopped early (${reason}).\n\nIt will try again in two hours. If this keeps happening, data/bot.log has the detail.`,
  pipelineExitCode: (code: string) => `exit code ${code}`,
  pipelineHadFailures: [
    "The job search finished, but a part of it failed — some postings were not scored or packaged.",
    "",
    "It will try them again in two hours. If this keeps happening, data/bot.log has the reason.",
  ].join("\n"),
  pipelineCouldNotStart: (reason: string) => `The job search could not start:\n${reason}`,

  crashed: (reason: string) =>
    `The bot crashed and is restarting:\n${reason}\n\nIf this repeats, data/bot.log has the stack trace.`,
} as const;
