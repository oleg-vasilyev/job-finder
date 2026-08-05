export const copy = {
  interviewNotice: (who: string, subject: string, gist: string) =>
    `🎉 Looks like an interview invite!\n${who}: ${subject}\n${gist}\nThe email is in Gmail — reply yourself.`,
  rejectionNotice: (who: string, subject: string, gist: string) =>
    `Rejection: ${who} — ${subject}\n${gist}`,
  outreachNotice: (from: string, subject: string, gist: string) =>
    `Recruiter reaching out: ${from}\n${subject}\n${gist}`,
  noGist: "",
} as const;
