import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { rootDir } from "#shared/env.ts";


// Operational settings live in config/settings.yaml (gitignored);
// config/settings.example.yaml is the shareable template. What you're LOOKING
// FOR is stated once, in profile/profile.yaml — the search keywords and the
// title pre-filter are derived from profile.targets. Anything set explicitly in
// settings.yaml wins over the derived value, and anything absent everywhere
// falls back to the defaults below.

const CONFIG_PATH = resolve(rootDir, "config", "settings.yaml");
const PROFILE_PATH = resolve(rootDir, "profile", "profile.yaml");

// LinkedIn guest result pages to walk per saved search.
const DEFAULT_PAGES_PER_SEARCH = 2;

// Jobs per scoring LLM call, and the score routing thresholds (0-100).
const DEFAULT_SCORE_BATCH_SIZE = 8;
const DEFAULT_PREPARE_THRESHOLD = 75;
const DEFAULT_REVIEW_THRESHOLD = 60;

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

function readYaml(path: string): Record<string, any> {
  if (!existsSync(path)) {
    return {};
  }

  return parse(readFileSync(path, "utf8")) ?? {};
}

interface LinkedInSearch {
  keywords: string;
  location: string;
  remoteOnly: boolean;
}

const user = readYaml(CONFIG_PATH);
const profile = readYaml(PROFILE_PATH);

const targets = profile.targets ?? {};
const primaryStack: string[] = (targets.primary_stack ?? []).map(String);

// Your main framework drives the search keywords; your city scopes local searches.
const mainTech = primaryStack[0] ?? "Frontend";
const homeLocation = String(profile.identity?.location ?? "Worldwide");
const targetsManagement = [...(targets.roles_primary ?? []), ...(targets.roles_secondary ?? [])].some(
  (role) => /manager/i.test(String(role))
);

const escapeRegex = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
  { keywords: "Frontend", location: homeLocation, remoteOnly: false },
  ...(targetsManagement
    ? [{ keywords: "Engineering Manager", location: homeLocation, remoteOnly: false }]
    : []),
  { keywords: mainTech, location: "Worldwide", remoteOnly: true },
];

const derivedRemotiveSearches = [
  mainTech.toLowerCase(),
  "frontend lead",
  ...(targetsManagement ? ["frontend engineering manager"] : []),
];

const compile = (patterns: string[]): RegExp[] => patterns.map((pattern) => new RegExp(pattern, "i"));

// `include`/`exclude` replace the derived lists outright; `extraInclude`/
// `extraExclude` are appended to them, so you can add a niche pattern without
// restating your whole stack.
const titleInclude = [
  ...(user.titleFilter?.include ?? derivedTitleInclude),
  ...(user.titleFilter?.extraInclude ?? []),
];
const titleExclude = [
  ...(user.titleFilter?.exclude ?? DEFAULT_TITLE_EXCLUDE),
  ...(user.titleFilter?.extraExclude ?? []),
];

export const config = {
  dbPath: "data/jobs.db",
  llm: {
    scoringModel: "sonnet",
    packageModel: "sonnet",
    scoreBatchSize: DEFAULT_SCORE_BATCH_SIZE,
    ...user.llm,
  },
  packages: {
    outDir: "out/packages",
    chromePath: user.chromePath ?? "",
  },
  thresholds: {
    prepare: DEFAULT_PREPARE_THRESHOLD,
    review: DEFAULT_REVIEW_THRESHOLD,
    ...user.thresholds,
  },
  titleFilter: {
    include: compile(titleInclude),
    exclude: compile(titleExclude),
  },
  atsWatchlist: (user.sources?.atsWatchlist ?? { greenhouse: [], lever: [], ashby: [] }) as {
    greenhouse: string[];
    lever: string[];
    ashby: string[];
  },
  remotive: {
    searches: (user.sources?.remotive?.searches ?? derivedRemotiveSearches) as string[],
  },
  linkedinGuest: {
    pagesPerSearch: user.sources?.linkedin?.pagesPerSearch ?? DEFAULT_PAGES_PER_SEARCH,
    searches: (user.sources?.linkedin?.searches ?? derivedLinkedInSearches) as LinkedInSearch[],
  },
};
