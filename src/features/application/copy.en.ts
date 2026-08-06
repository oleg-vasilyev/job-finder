const PACKAGE_COMMENT_PREFIX = "**Application package ready**";
const FORM_COMMENT_PREFIX = "**Form answers**";

export const copy = {
  packageCommentPrefix: PACKAGE_COMMENT_PREFIX,
  formCommentPrefix: FORM_COMMENT_PREFIX,
  packageComment: (coverLetter: string, answers: string[]) =>
    `${PACKAGE_COMMENT_PREFIX} (auto-generated)\n\n**Cover letter:**\n${coverLetter}\n\n**Form answers:**\n${answers.join("\n")}`,
  packageCommentAnswer: (label: string, value: string) => `- **${label}**: ${value}`,

  formAnswersFile: (entries: string[]) => entries.join("\n\n"),
  formAnswersFileEntry: (label: string, value: string) => `**${label}**: ${value}`,

  formNotScannable: (url: string) =>
    `${FORM_COMMENT_PREFIX}\nNo auto-scannable form (LinkedIn / Workday / other). Open the posting and fill it manually:\n${url}`,
  formNoFields: (formUrl: string) =>
    `${FORM_COMMENT_PREFIX}\nCouldn't read fields from the form — fill manually:\n${formUrl}`,
  formScanFailed: (reason: string, formUrl: string) =>
    `${FORM_COMMENT_PREFIX}\nForm scan failed (${reason}) — fill manually:\n${formUrl}`,
  formAnswersDrafted: (fieldCount: number, lines: string[]) =>
    `${FORM_COMMENT_PREFIX} (${fieldCount} fields, auto-drafted — review before submitting)\n\n${lines.join("\n")}`,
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
