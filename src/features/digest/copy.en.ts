export const copy = {
  searchTally: (count: string, word: string) => `${count} ${word}`,
  runHeadline: (newJobs: string, scored: string, archived: string) =>
    `Radar: +${newJobs} new jobs, ${scored} of interest on the board, ${archived} archived.`,
  hotHeading: (threshold: string) => `Hot (score ≥ ${threshold}):`,
  hotJob: (score: string, title: string, company: string, location: string, summary: string, url: string) =>
    `• [${score}] ${title} — ${company} (${location})\n  ${summary}\n  ${url}`,
  runDigest: (headline: string, hot: string[], boardUrl: string) =>
    [headline, ...(hot.length > 0 ? ["", ...hot] : []), "", `Board: ${boardUrl}`].join("\n"),
  locationUnknown: "?",

  idleReport: () =>
    "Daily report\n\nNo searches ran in the last 24 hours — the bot was not running.\nIts log is data/bot.log.",
  dailyReport: (
    seen: string,
    matched: string,
    added: string,
    boarded: string,
    quietNote: string,
    waiting: string,
    boardUrl: string
  ) => `Daily report — last 24 hours

Postings seen:    ${seen}
Matched filter:   ${matched}
New to us:        ${added}
Put on the board: ${boarded}${quietNote}

Waiting for you on the board: ${waiting}
${boardUrl}`,
  seenAcross: (fetched: string, searches: string) => `${fetched} across ${searches}`,
  matchedShare: (relevant: string, share: string) => `${relevant} (${share})`,
  quietDay: "\n\nNothing new cleared scoring — a quiet day, not a broken one.",
  noQuietDay: "",
  searchOne: "search",
  searchMany: "searches",
  shareOfNothing: "—",
} as const;
