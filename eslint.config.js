import unusedImports from "eslint-plugin-unused-imports";
import tsParser from "@typescript-eslint/parser";

// Lint rules that enforce the conventions in CLAUDE.md, so that a convention is
// a build error rather than something a reviewer has to remember. Anything that
// can be checked mechanically belongs here; CLAUDE.md keeps only the rules that
// need judgement.
//

// Rules with no core equivalent. They are small enough to live inline rather
// than as a published plugin.
const project = {
  rules: {
    // "No magic numbers" as this project actually means it: a number must be
    // *named*, so it may appear in a `const NAME = …` initializer and nowhere
    // else. The core no-magic-numbers rule cannot express that — it flags
    // `const POLL_RETRY_MS = 10 * 1000`, which is the very shape the convention
    // asks for. 0 and 1 are exempt: an index, a length or a step is not a magic
    // number.
    "named-numbers": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          unnamed: "Name this number with a const — the intent has to fit in the name.",
        },
      },
      create(context) {
        const ALWAYS_CLEAR = new Set([0, 1]);

        const namesTheNumber = (node) => {
          for (let current = node.parent; current; current = current.parent) {
            switch (current.type) {
              case "VariableDeclarator":
                return current.parent.kind === "const";

              case "ArrowFunctionExpression":
              case "FunctionDeclaration":
              case "FunctionExpression":
                return false;

              default:
                break;
            }
          }

          return false;
        };

        return {
          Literal(node) {
            if (typeof node.value !== "number") {
              return;
            }

            const negated = node.parent.type === "UnaryExpression" && node.parent.operator === "-";
            const value = negated ? -node.value : node.value;

            if (ALWAYS_CLEAR.has(value) || namesTheNumber(node)) {
              return;
            }

            context.report({ node: negated ? node.parent : node, messageId: "unnamed" });
          },
        };
      },
    },
    // `any` turns the compiler off for everything it touches, and every one
    // this project ever had was a parsed-JSON or parsed-YAML shape that wanted
    // coercing instead. Written inline rather than pulling in the whole
    // typescript-eslint plugin for a rule that is one node type.
    "no-any": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          any: "No `any` — coerce the value with #shared/parsing/parsed-values.ts, or narrow it with a guard.",
        },
      },
      create(context) {
        return {
          TSAnyKeyword(node) {
            context.report({ node, messageId: "any" });
          },
        };
      },
    },
    // A closed set of states is declared once, in a table, and read from it
    // everywhere else. A `case "scored":` spells the state a second time, so
    // the compiler cannot tell a renamed member from a typo, and a `switch`
    // stops being exhaustive in any way it can check. typeof comparisons and
    // the empty string are exempt — neither names a state.
    "named-states": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          spelled:
            "Read this state from the table that declares it, rather than spelling it again here.",
        },
      },
      create(context) {
        const isText = (node) => node.type === "Literal" && typeof node.value === "string";

        const asksTheType = (node) =>
          node.type === "UnaryExpression" && node.operator === "typeof";

        return {
          SwitchCase(node) {
            if (node.test && isText(node.test)) {
              context.report({ node: node.test, messageId: "spelled" });
            }
          },
          BinaryExpression(node) {
            if (node.operator !== "===" && node.operator !== "!==") {
              return;
            }

            if (asksTheType(node.left) || asksTheType(node.right)) {
              return;
            }

            for (const side of [node.left, node.right]) {
              if (isText(side) && side.value !== "") {
                context.report({ node: side, messageId: "spelled" });
              }
            }
          },
        };
      },
    },
    // A file has to read as the idea, not as prose around the idea. Naming
    // carries the intent; a product fact goes to PLAN.md, a deliberate cost to
    // TECH-DEBT.md, a convention to CLAUDE.md. Config files are exempt because
    // a non-obvious compiler or lint flag has nowhere else to live — which is
    // why this one may explain itself.
    "no-comments": {
      meta: {
        type: "suggestion",
        schema: [],
        messages: {
          comment:
            "No comments in src/ or scripts/ — rename until the code says it, or move the fact to PLAN.md, TECH-DEBT.md or CLAUDE.md.",
        },
      },
      create(context) {
        return {
          Program() {
            for (const comment of context.sourceCode.getAllComments()) {
              context.report({ loc: comment.loc, messageId: "comment" });
            }
          },
        };
      },
    },
    // Exactly two blank lines after the last import, so the imports read as a
    // header rather than as the first statements.
    //
    // The gap is measured to the first thing after the imports, comment or
    // statement — not to the first statement. Measuring to the statement would
    // count a comment block as blank lines, and the autofix would then replace
    // the range between the import and the statement with newlines, deleting
    // that comment. FoolProof's copy of this rule can measure to the statement
    // because it runs alongside a ban on comments; here the comments are still
    // being migrated, and the Stop hook applies fixes unattended.
    "blank-lines-after-imports": {
      meta: {
        type: "layout",
        fixable: "whitespace",
        schema: [],
        messages: {
          spacing: "Leave exactly two blank lines after the last import.",
        },
      },
      create(context) {
        const REQUIRED_BLANK_LINES = 2;

        return {
          Program(program) {
            const lastImportIndex = program.body.findLastIndex(
              (statement) => statement.type === "ImportDeclaration"
            );
            const lastImport = program.body[lastImportIndex];
            const firstStatement = program.body[lastImportIndex + 1];

            if (lastImport === undefined || firstStatement === undefined) {
              return;
            }

            const [firstComment] = context.sourceCode.getCommentsAfter(lastImport);
            const nextThing = firstComment ?? firstStatement;
            const blankLines = nextThing.loc.start.line - lastImport.loc.end.line - 1;

            if (blankLines !== REQUIRED_BLANK_LINES) {
              context.report({
                loc: lastImport.loc,
                messageId: "spacing",
                fix: (fixer) =>
                  fixer.replaceTextRange(
                    [lastImport.range[1], nextThing.range[0]],
                    "\n".repeat(REQUIRED_BLANK_LINES + 1)
                  ),
              });
            }
          },
        };
      },
    },
  },
};

// Every feature folder, and the one exemption. `bot` orchestrates the others by
// design — the same job src/run.ts does for a single pass — so it is the only
// folder allowed to import another feature.
const FEATURES = [
  "sources",
  "ingest",
  "scoring",
  "application",
  "board",
  "digest",
  "mail",
  "setup",
  "bot",
];

const ORCHESTRATOR = "bot";

const SPECS_AND_STUBS = ["src/**/*.spec.ts", "src/**/*.stub.ts"];

// Alias bans are written as `regex`, never as `group`. A `group` pattern is
// matched with gitignore syntax, where a line starting with `#` is a *comment*
// — so every `#alias/**` ban is silently a rule that can never fire. Two of
// these shipped that way before a deliberate violation was tried against them.
const RELATIVE_IMPORTS = {
  group: ["./*", "../*"],
  message: "No relative imports — use the #alias declared in package.json, even for a sibling.",
};

// Anything that reaches the world. A pure layer may not import these, however
// convenient: the point of domain/ and render/ is that a spec can exercise them
// with no token, no database and no network.
const REACHES_THE_WORLD =
  "^(node:|playwright-core$|imapflow$|mailparser$|yaml$" +
  "|#shared/(chrome-pdf|claude-cli|http|linkedin)/" +
  "|#shared/config/(config-instance|env|profile-file)\\.ts$" +
  "|#shared/logging/logger\\.ts$" +
  "|#shared/repository/(repository-instance|sqlite-repository|connection)\\.ts$" +
  "|#shared/telegram/telegram-client\\.ts$" +
  "|#shared/timing/sleep\\.ts$" +
  "|#shared/trello/(trello-client|board-lists)\\.ts$)";

const impureImports = (layer) => ({
  regex: REACHES_THE_WORLD,
  message: `${layer}/ is pure — no I/O, no parsers, no clients, no clock. Take what you need as an argument.`,
});

const otherFeatures = (feature) => ({
  regex: `^#(${FEATURES.filter((other) => other !== feature).join("|")})/`,
  message: `A feature is a folder you can delete. ${feature}/ may not import another feature — move what they share into shared/, or let bot/ do the orchestrating.`,
});

const DOMAIN_IS_THE_BOTTOM = {
  regex: "^#[^/]+/(render|io)/|^#[^/]+/[^/]*-feature\\.ts$",
  message:
    "domain/ is the bottom layer: it may not reach render/, io/, or a feature's composition root.",
};

const RENDER_RETURNS_TEXT = {
  regex: "^#[^/]+/io/|^#[^/]+/[^/]*-feature\\.ts$",
  message: "render/ may not reach io/ — a renderer returns text, it does not send it.",
};

// Flat config *replaces* a rule rather than merging it, so the most specific
// block for a file has to carry every pattern that should apply to it. These
// are built rather than written out for exactly that reason: a hand-maintained
// copy drifts, and a dropped pattern looks the same as a clean codebase.
const restrictedImports = (patterns) => ({
  "no-restricted-imports": ["error", { patterns: [RELATIVE_IMPORTS, ...patterns] }],
});

const layerZones = FEATURES.flatMap((feature) => {
  const independence = feature === ORCHESTRATOR ? [] : [otherFeatures(feature)];

  return [
    {
      files: [`src/features/${feature}/**/*.ts`],
      rules: restrictedImports(independence),
    },
    {
      files: [`src/features/${feature}/domain/**/*.ts`],
      ignores: SPECS_AND_STUBS,
      rules: restrictedImports([...independence, DOMAIN_IS_THE_BOTTOM, impureImports("domain")]),
    },
    {
      files: [`src/features/${feature}/render/**/*.ts`],
      ignores: SPECS_AND_STUBS,
      rules: restrictedImports([...independence, RENDER_RETURNS_TEXT, impureImports("render")]),
    },
  ];
});

const NO_RELATIVE_IMPORTS = restrictedImports([]);

export default [
  {
    ignores: ["node_modules/**", "data/**", "out/**", "dist/**", "reports/**"],
  },
  {
    // scripts/ shares the style rules but not the app rules below: a dev utility
    // may print to the console.
    files: ["src/**/*.ts", "scripts/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
    },
    plugins: {
      "unused-imports": unusedImports,
      project,
    },
    rules: {
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "warn",
        { vars: "all", varsIgnorePattern: "^_", args: "none" },
      ],
      curly: ["error", "all"],
      "prefer-const": "error",
      "no-var": "error",
      "project/no-any": "error",
      "project/no-comments": "error",
      "project/blank-lines-after-imports": "error",
      ...NO_RELATIVE_IMPORTS,
    },
  },
  {
    files: ["src/**/*.ts"],
    ignores: ["src/**/*.spec.ts", "src/**/*.stub.ts"],
    rules: {
      // App logging goes through the scoped logger. Raw console output is for
      // scripts/ dev utilities, which this block does not cover.
      "no-console": "error",
      "project/named-numbers": "error",
      "project/named-states": "error",
    },
  },
  {
    // The logger is the one file allowed to reach the console — it is the
    // wrapper everything else uses instead.
    files: ["src/shared/logging/logger.ts"],
    rules: {
      "no-console": "off",
    },
  },

  ...layerZones,

];
