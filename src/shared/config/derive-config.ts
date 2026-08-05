// Everything settings.yaml and profile.yaml turn into, as one pure function.
// Both arrive as `unknown` because a user writes them by hand: a mistyped block
// must fall back to the default, not crash the bot on startup.

// LinkedIn guest result pages to walk per saved search.
const DEFAULT_PAGES_PER_SEARCH = 2;

// Jobs per scoring LLM call, and the score routing thresholds (0-100).
const DEFAULT_SCORE_BATCH_SIZE = 8;
const DEFAULT_PREPARE_THRESHOLD = 75;
const DEFAULT_REVIEW_THRESHOLD = 60;

const DEFAULT_SCORING_MODEL = "sonnet";
const DEFAULT_PACKAGE_MODEL = "sonnet";

const DEFAULT_DB_PATH = "data/jobs.db";
const DEFAULT_PACKAGE_DIR = "out/packages";

// Title noise that's a poor fit whatever your stack is.
const DEFAULT_TITLE_EXCLUDE = [
  "\\bwordpress\\b",
  "\\bshopify\\b",
  "\\bdrupal\\b",
  "intern(ship)?\\b",
  "\\bjunior\\b",
];

// Role wording worth surfacing regardless of framework.
const GENERIC_ROLE_PATTERNS = ["front[\\s-]?end", "web (developer|engineer)", "(team|tech) lead"];

// Fallbacks when the profile says nothing about stack or location.
const FALLBACK_TECH = "Frontend";
const FALLBACK_LOCATION = "Worldwide";

export interface TitleFilter {
  include: RegExp[];
  exclude: RegExp[];
}

export interface LinkedInSearch {
  keywords: string;
  location: string;
  remoteOnly: boolean;
}

export interface AtsWatchlist {
  greenhouse: string[];
  lever: string[];
  ashby: string[];
}

export interface Config {
  dbPath: string;
  llm: { scoringModel: string; packageModel: string; scoreBatchSize: number };
  packages: { outDir: string; chromePath: string };
  thresholds: { prepare: number; review: number };
  titleFilter: TitleFilter;
  atsWatchlist: AtsWatchlist;
  remotive: { searches: string[] };
  linkedinGuest: { pagesPerSearch: number; searches: LinkedInSearch[] };
}

// A key written with nothing after it (`include:`) parses as null, not as a
// missing key, and it has to mean "use the derived list" like an absent key
// does — the alternative is an empty include list, which silently filters every
// job out.
const isUnset = (value: unknown): boolean => value === undefined || value === null;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : [];

const asString = (value: unknown, fallback: string): string =>
  typeof value === "string" && value.length > 0 ? value : fallback;

const asNumber = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const escapeRegex = (term: string): string => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const compile = (patterns: string[]): RegExp[] =>
  patterns.map((pattern) => new RegExp(pattern, "i"));

const asLinkedInSearches = (value: unknown): LinkedInSearch[] =>
  Array.isArray(value)
    ? value.map((entry) => {
        const search = asRecord(entry);

        return {
          keywords: asString(search["keywords"], ""),
          location: asString(search["location"], FALLBACK_LOCATION),
          remoteOnly: search["remoteOnly"] === true,
        };
      })
    : [];

export function deriveConfig(settingsFile: unknown, profileFile: unknown): Config {
  const settings = asRecord(settingsFile);
  const profile = asRecord(profileFile);

  const targets = asRecord(profile["targets"]);
  const primaryStack = asStrings(targets["primary_stack"]);

  // Your main framework drives the search keywords; your city scopes local searches.
  const mainTech = primaryStack[0] ?? FALLBACK_TECH;
  const homeLocation = asString(asRecord(profile["identity"])["location"], FALLBACK_LOCATION);
  const targetsManagement = [
    ...asStrings(targets["roles_primary"]),
    ...asStrings(targets["roles_secondary"]),
  ].some((role) => /manager/i.test(role));

  // Cheap keyword pre-filter: your stack plus generic role wording.
  const derivedTitleInclude = [
    ...primaryStack.map((tech) => escapeRegex(tech.toLowerCase())),
    ...GENERIC_ROLE_PATTERNS,
    ...(targetsManagement ? ["engineering manager"] : []),
  ];

  // Your stack where you live, the same stack fully remote, plus management
  // searches when you target those roles.
  const derivedLinkedInSearches: LinkedInSearch[] = [
    { keywords: mainTech, location: homeLocation, remoteOnly: false },
    { keywords: FALLBACK_TECH, location: homeLocation, remoteOnly: false },
    ...(targetsManagement
      ? [{ keywords: "Engineering Manager", location: homeLocation, remoteOnly: false }]
      : []),
    { keywords: mainTech, location: FALLBACK_LOCATION, remoteOnly: true },
  ];

  const derivedRemotiveSearches = [
    mainTech.toLowerCase(),
    "frontend lead",
    ...(targetsManagement ? ["frontend engineering manager"] : []),
  ];

  // `include`/`exclude` replace the derived lists outright; `extraInclude`/
  // `extraExclude` are appended to them, so you can add a niche pattern without
  // restating your whole stack.
  const userTitleFilter = asRecord(settings["titleFilter"]);
  const titleInclude = [
    ...(isUnset(userTitleFilter["include"])
      ? derivedTitleInclude
      : asStrings(userTitleFilter["include"])),
    ...asStrings(userTitleFilter["extraInclude"]),
  ];
  const titleExclude = [
    ...(isUnset(userTitleFilter["exclude"])
      ? DEFAULT_TITLE_EXCLUDE
      : asStrings(userTitleFilter["exclude"])),
    ...asStrings(userTitleFilter["extraExclude"]),
  ];

  const llm = asRecord(settings["llm"]);
  const thresholds = asRecord(settings["thresholds"]);
  const sources = asRecord(settings["sources"]);
  const watchlist = asRecord(sources["atsWatchlist"]);
  const remotive = asRecord(sources["remotive"]);
  const linkedin = asRecord(sources["linkedin"]);

  return {
    dbPath: DEFAULT_DB_PATH,
    llm: {
      scoringModel: asString(llm["scoringModel"], DEFAULT_SCORING_MODEL),
      packageModel: asString(llm["packageModel"], DEFAULT_PACKAGE_MODEL),
      scoreBatchSize: asNumber(llm["scoreBatchSize"], DEFAULT_SCORE_BATCH_SIZE),
    },
    packages: {
      outDir: DEFAULT_PACKAGE_DIR,
      chromePath: asString(settings["chromePath"], ""),
    },
    thresholds: {
      prepare: asNumber(thresholds["prepare"], DEFAULT_PREPARE_THRESHOLD),
      review: asNumber(thresholds["review"], DEFAULT_REVIEW_THRESHOLD),
    },
    titleFilter: {
      include: compile(titleInclude),
      exclude: compile(titleExclude),
    },
    atsWatchlist: {
      greenhouse: asStrings(watchlist["greenhouse"]),
      lever: asStrings(watchlist["lever"]),
      ashby: asStrings(watchlist["ashby"]),
    },
    remotive: {
      searches: isUnset(remotive["searches"])
        ? derivedRemotiveSearches
        : asStrings(remotive["searches"]),
    },
    linkedinGuest: {
      pagesPerSearch: asNumber(linkedin["pagesPerSearch"], DEFAULT_PAGES_PER_SEARCH),
      searches: isUnset(linkedin["searches"])
        ? derivedLinkedInSearches
        : asLinkedInSearches(linkedin["searches"]),
    },
  };
}
