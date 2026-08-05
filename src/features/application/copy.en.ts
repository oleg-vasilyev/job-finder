// Marks the bot's auto-generated package comment. Used both to write the
// comment and to find the previous one and delete it, so it is a key of its own
// rather than a prefix of the template below.
const PACKAGE_COMMENT_PREFIX = "**Application package ready**";

export const copy = {
  packageCommentPrefix: PACKAGE_COMMENT_PREFIX,
  packageComment: (coverLetter: string, answers: string[]) =>
    `${PACKAGE_COMMENT_PREFIX} (auto-generated)\n\n**Cover letter:**\n${coverLetter}\n\n**Form answers:**\n${answers.join("\n")}`,
  packageCommentAnswer: (label: string, value: string) => `- **${label}**: ${value}`,

  formAnswersFile: (entries: string[]) => entries.join("\n\n"),
  formAnswersFileEntry: (label: string, value: string) => `**${label}**: ${value}`,

  formNotScannable: (url: string) =>
    `**Form answers**\nNo auto-scannable form (LinkedIn / Workday / other). Open the posting and fill it manually:\n${url}`,
  formNoFields: (formUrl: string) =>
    `**Form answers**\nCouldn't read fields from the form — fill manually:\n${formUrl}`,
  formScanFailed: (reason: string, formUrl: string) =>
    `**Form answers**\nForm scan failed (${reason}) — fill manually:\n${formUrl}`,
  formAnswersDrafted: (fieldCount: number, lines: string[]) =>
    `**Form answers** (${fieldCount} fields, auto-drafted — review before submitting)\n\n${lines.join("\n")}`,
  formAnswerLine: (label: string, answer: string, note: string) =>
    `- **${label}:** ${answer}${note}`,
  formAnswerNote: (note: string) => ` _(${note})_`,
  formAnswerBlank: "—",

  approvalCard: (score: string, title: string, company: string) =>
    `Ready to approve: [${score}] ${title} — ${company}\nCV, cover letter and form answers are on the card. Apply, then mark it here.`,
  buttonJob: "🔗 Job",
  buttonTrelloCard: "📋 Trello card",
  buttonApplied: "✅ Applied",
  buttonCancel: "🚫 Cancel",
} as const;
