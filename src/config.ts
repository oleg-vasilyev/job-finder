import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { rootDir } from "./lib/env.ts";

// System defaults. User overrides live in config.yaml (gitignored);
// config.example.yaml is the shareable template. Anything omitted from
// config.yaml falls back to these values.
const defaults = {
  llm: { scoringModel: "sonnet", packageModel: "sonnet", scoreBatchSize: 8 },
  thresholds: { prepare: 75, review: 60 },
  chromePath: "",
  titleFilter: {
    include: [
      "angular",
      "front[\\s-]?end",
      "\\bui\\b.*(engineer|developer)",
      "typescript",
      "web (developer|engineer)",
      "engineering manager",
      "(team|tech) lead",
    ],
    exclude: ["\\bwordpress\\b", "\\bshopify\\b", "\\bdrupal\\b", "intern(ship)?\\b", "\\bjunior\\b"],
  },
  sources: {
    linkedin: {
      pagesPerSearch: 2,
      searches: [{ keywords: "Frontend", location: "Worldwide", remoteOnly: true }],
    },
    remotive: { searches: ["frontend"] },
    atsWatchlist: { greenhouse: [] as string[], lever: [] as string[], ashby: [] as string[] },
  },
};

interface LinkedInSearch {
  keywords: string;
  location: string;
  remoteOnly: boolean;
}

const userPath = resolve(rootDir, "config.yaml");
const user: Record<string, any> = existsSync(userPath)
  ? (parse(readFileSync(userPath, "utf8")) ?? {})
  : {};

const compile = (patterns: string[]): RegExp[] => patterns.map((p) => new RegExp(p, "i"));

export const config = {
  dbPath: "data/jobs.db",
  llm: { ...defaults.llm, ...user.llm },
  packages: {
    outDir: "out/packages",
    chromePath: user.chromePath ?? defaults.chromePath,
  },
  thresholds: { ...defaults.thresholds, ...user.thresholds },
  titleFilter: {
    include: compile(user.titleFilter?.include ?? defaults.titleFilter.include),
    exclude: compile(user.titleFilter?.exclude ?? defaults.titleFilter.exclude),
  },
  atsWatchlist: (user.sources?.atsWatchlist ?? defaults.sources.atsWatchlist) as {
    greenhouse: string[];
    lever: string[];
    ashby: string[];
  },
  remotive: (user.sources?.remotive ?? defaults.sources.remotive) as { searches: string[] },
  linkedinGuest: (user.sources?.linkedin ?? defaults.sources.linkedin) as {
    pagesPerSearch: number;
    searches: LinkedInSearch[];
  },
};
