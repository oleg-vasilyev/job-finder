import {
  asNumber,
  asRecord,
  asString,
  asStrings,
  isUnset,
} from "#shared/parsing/parsed-values.ts";
import { Effort } from "#shared/config/effort-states.ts";
import type { TitleFilter } from "#shared/title-filter/title-filter.ts";


const DEFAULT_PAGES_PER_SEARCH = 2;

const DEFAULT_SCORE_BATCH_SIZE = 8;
const DEFAULT_PREPARE_THRESHOLD = 75;
const DEFAULT_REVIEW_THRESHOLD = 60;

const DEFAULT_BOARD_MINUTES = 10;
const DEFAULT_MAIL_MINUTES = 120;
const DEFAULT_PIPELINE_HOURS = 12;
const LONGEST_REFUSED_INTERVAL = 0;

const DEFAULT_SCORING_MODEL = "sonnet";
const DEFAULT_PACKAGE_MODEL = "sonnet";

const DEFAULT_DB_PATH = "data/jobs.db";
const DEFAULT_PACKAGE_DIR = "out/packages";

const DEFAULT_TITLE_EXCLUDE = [
  "\\bwordpress\\b",
  "\\bshopify\\b",
  "\\bdrupal\\b",
  "intern(ship)?\\b",
  "\\bjunior\\b",
];

const GENERIC_ROLE_PATTERNS = ["front[\\s-]?end", "web (developer|engineer)", "(team|tech) lead"];

const FALLBACK_TECH = "Frontend";
const FALLBACK_LOCATION = "Worldwide";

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
  llm: {
    scoringModel: string;
    scoringEffort: Effort | null;
    packageModel: string;
    packageEffort: Effort | null;
    scoreBatchSize: number;
  };
  packages: { outDir: string; chromePath: string };
  thresholds: { prepare: number; review: number };
  schedule: { boardMinutes: number; mailMinutes: number; pipelineHours: number };
  titleFilter: TitleFilter;
  atsWatchlist: AtsWatchlist;
  remotive: { searches: string[] };
  linkedinGuest: { pagesPerSearch: number; searches: LinkedInSearch[] };
}

const escapeRegex = (term: string): string => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const compile = (patterns: string[]): RegExp[] =>
  patterns.map((pattern) => {
    try {
      return new RegExp(pattern, "i");
    } catch {
      throw new Error(`titleFilter in settings.yaml is not a valid pattern: ${pattern}`);
    }
  });

const asInterval = (value: unknown, key: string, fallback: number): number => {
  const interval = asNumber(value, fallback);

  if (interval <= LONGEST_REFUSED_INTERVAL) {
    throw new Error(
      `schedule.${key} in settings.yaml must be a positive number, got ${String(interval)}`
    );
  }

  return interval;
};

const EFFORTS: readonly unknown[] = Object.values(Effort);

const isEffort = (value: unknown): value is Effort => EFFORTS.includes(value);

const asEffort = (value: unknown, key: string): Effort | null => {
  if (isUnset(value)) {
    return null;
  }

  if (!isEffort(value)) {
    throw new Error(
      `llm.${key} in settings.yaml must be one of ${EFFORTS.join(", ")}, got ${String(value)}`
    );
  }

  return value;
};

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

  const mainTech = primaryStack[0] ?? FALLBACK_TECH;
  const homeLocation = asString(asRecord(profile["identity"])["location"], FALLBACK_LOCATION);
  const targetsManagement = [
    ...asStrings(targets["roles_primary"]),
    ...asStrings(targets["roles_secondary"]),
  ].some((role) => /manager/i.test(role));

  const derivedTitleInclude = [
    ...primaryStack.map((tech) => escapeRegex(tech.toLowerCase())),
    ...GENERIC_ROLE_PATTERNS,
    ...(targetsManagement ? ["engineering manager"] : []),
  ];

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
  const schedule = asRecord(settings["schedule"]);
  const sources = asRecord(settings["sources"]);
  const watchlist = asRecord(sources["atsWatchlist"]);
  const remotive = asRecord(sources["remotive"]);
  const linkedin = asRecord(sources["linkedin"]);

  return {
    dbPath: DEFAULT_DB_PATH,
    llm: {
      scoringModel: asString(llm["scoringModel"], DEFAULT_SCORING_MODEL),
      scoringEffort: asEffort(llm["scoringEffort"], "scoringEffort"),
      packageModel: asString(llm["packageModel"], DEFAULT_PACKAGE_MODEL),
      packageEffort: asEffort(llm["packageEffort"], "packageEffort"),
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
    schedule: {
      boardMinutes: asInterval(schedule["boardMinutes"], "boardMinutes", DEFAULT_BOARD_MINUTES),
      mailMinutes: asInterval(schedule["mailMinutes"], "mailMinutes", DEFAULT_MAIL_MINUTES),
      pipelineHours: asInterval(schedule["pipelineHours"], "pipelineHours", DEFAULT_PIPELINE_HOURS),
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
