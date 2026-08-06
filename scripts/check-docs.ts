import { readdirSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";


const DOCUMENTS = ["README.md", "PLAN.md", "CLAUDE.md", "TECH-DEBT.md"];

const SESSION_DOCUMENT = "CLAUDE.md";

const SESSION_LINE_BUDGET = 285;

const TREE_DOCUMENT = "CLAUDE.md";

const SCRIPTS_DOCUMENT = "README.md";

const FEATURE_FOLDERS = "src/features";
const SHARED_FOLDERS = "src/shared";
const LAUNCHER_FOLDER = "scripts";

const NON_ASCII = /[^\x00-\x7F]/;

const ROOMY_ENOUGH = 9;

const NOTHING = 0;

const FIRST_GROUP = 1;

const read = (file: string): string => readFileSync(file, "utf8");

const headingsOf = (text: string): readonly string[] =>
  (text.match(/^#+ .+$/gm) ?? []).map((heading) => heading.replace(/^#+ /, ""));

const anchorOf = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, "")
    .trim()
    .replace(/ +/g, "-");

const withoutFencedBlocks = (text: string): string => text.replace(/```[\s\S]*?```/g, "");

const backtickedWordsOf = (text: string): ReadonlySet<string> =>
  new Set(
    [...withoutFencedBlocks(text).matchAll(/`([^`]+)`/g)].flatMap((match) =>
      (match[FIRST_GROUP] ?? "").split(/[\s/]+/)
    )
  );

const anchorsByDocument = (): Record<string, ReadonlySet<string>> =>
  Object.fromEntries(
    DOCUMENTS.map((file) => [file, new Set(headingsOf(read(file)).map(anchorOf))])
  );

const brokenLinks = (): readonly string[] => {
  const anchors = anchorsByDocument();

  return DOCUMENTS.flatMap((file) =>
    [...read(file).matchAll(/\]\(([^)]+)\)/g)].flatMap((match) => {
      const link = match[FIRST_GROUP] ?? "";

      if (link.startsWith("http") || link.startsWith("#")) {
        return [];
      }

      const [path = "", anchor] = link.split("#");
      const target = normalize(join(dirname(file), path)).split("\\").join("/");

      if (!existsSync(target)) {
        return [`${file}: links to ${link}, which does not exist`];
      }

      const known = anchors[target];

      if (anchor !== undefined && known !== undefined && !known.has(anchor)) {
        return [`${file}: links to ${link}, but that heading is not in ${target}`];
      }

      return [];
    })
  );
};

const foldersMissingFromTheTree = (parent: string): readonly string[] => {
  const tree = read(TREE_DOCUMENT);

  return readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) => !tree.includes(`${entry.name}/`))
    .map((entry) => `${TREE_DOCUMENT}: does not mention ${parent}/${entry.name}/`);
};

const scriptsOutOfStep = (): readonly string[] => {
  const scripts = Object.keys(
    (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts
  );
  const documented = backtickedWordsOf(read(SCRIPTS_DOCUMENT));

  return scripts
    .filter((name) => !documented.has(name))
    .map((name) => `${SCRIPTS_DOCUMENT}: does not list the "${name}" script`);
};

const sourceFilesIn = (folder: string): readonly string[] =>
  readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => name.endsWith(".ts"))
    .filter((name) => !name.endsWith(".spec.ts") && !name.endsWith(".stub.ts"));

const crowdedLayers = (): readonly string[] =>
  readdirSync(FEATURE_FOLDERS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((feature) =>
      readdirSync(join(FEATURE_FOLDERS, feature.name), { withFileTypes: true })
        .filter((layer) => layer.isDirectory())
        .flatMap((layer) => {
          const folder = join(FEATURE_FOLDERS, feature.name, layer.name);
          const files = sourceFilesIn(folder).length;

          return files <= ROOMY_ENOUGH
            ? []
            : [
                `${folder}: ${String(files)} files at one level — name the things they serve as folders rather than raising the number`,
              ];
        })
    );

const overBudget = (): readonly string[] => {
  const lines = read(SESSION_DOCUMENT).split("\n").length;

  if (lines <= SESSION_LINE_BUDGET) {
    return [];
  }

  return [
    `${SESSION_DOCUMENT}: ${String(lines)} lines, budget is ${String(SESSION_LINE_BUDGET)} — move a paragraph out rather than raising the number`,
  ];
};

const launchersWithNonAscii = (): readonly string[] =>
  readdirSync(LAUNCHER_FOLDER, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ps1"))
    .filter((entry) => NON_ASCII.test(read(join(LAUNCHER_FOLDER, entry.name))))
    .map(
      (entry) =>
        `${LAUNCHER_FOLDER}/${entry.name}: holds a non-ASCII character — Windows PowerShell reads a BOM-less script as ANSI, and one em dash ends a string early`
    );

const complaints = [
  ...brokenLinks(),
  ...launchersWithNonAscii(),
  ...foldersMissingFromTheTree(FEATURE_FOLDERS),
  ...foldersMissingFromTheTree(SHARED_FOLDERS),
  ...scriptsOutOfStep(),
  ...crowdedLayers(),
  ...overBudget(),
];

for (const complaint of complaints) {
  console.error(complaint);
}

const headroom = (): string => {
  const left = SESSION_LINE_BUDGET - read(SESSION_DOCUMENT).split("\n").length;

  return `${SESSION_DOCUMENT} has ${String(left)} line(s) of budget left`;
};

console.log(
  complaints.length === NOTHING
    ? `documents agree: ${String(DOCUMENTS.length)} files, links and anchors resolve — ${headroom()}`
    : `${String(complaints.length)} problem(s) in the documents`
);

process.exit(complaints.length === NOTHING ? NOTHING : FIRST_GROUP);
