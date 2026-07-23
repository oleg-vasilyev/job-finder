export const config = {
  dbPath: "data/jobs.db",

  llm: {
    scoringModel: "sonnet",
    packageModel: "sonnet",
    scoreBatchSize: 8,
  },

  packages: {
    outDir: "out/packages",
    chromePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  },

  thresholds: {
    prepare: 75,
    review: 60,
  },

  titleFilter: {
    include: [
      /angular/i,
      /front[\s-]?end/i,
      /\bui\b.*(engineer|developer)/i,
      /typescript/i,
      /web (developer|engineer)/i,
      /engineering manager/i,
      /(team|tech) lead/i,
    ],
    exclude: [/\bwordpress\b/i, /\bshopify\b/i, /\bdrupal\b/i, /intern(ship)?\b/i, /\bjunior\b/i],
  },

  // Вотчлист компаний с публичными ATS-бордами (прямые формы заявок).
  // Слаги проверяются на лету: несуществующие просто логируются как failed — смело добавляй кандидатов.
  atsWatchlist: {
    greenhouse: ["gitlab", "dropbox", "elastic", "grafanalabs", "postman"],
    lever: [],
    ashby: ["linear", "ramp"],
  },

  remotive: {
    searches: ["angular", "frontend lead", "frontend engineering manager"],
  },

  weworkremotely: {
    feeds: [
      "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss",
      "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss",
    ],
  },

  linkedinGuest: {
    searches: [
      { keywords: "Angular", location: "Tbilisi, Georgia", remoteOnly: false },
      { keywords: "Frontend", location: "Tbilisi, Georgia", remoteOnly: false },
      { keywords: "Engineering Manager", location: "Tbilisi, Georgia", remoteOnly: false },
      { keywords: "Angular", location: "Worldwide", remoteOnly: true },
    ],
    pagesPerSearch: 2,
  },
};
