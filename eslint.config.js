import unusedImports from "eslint-plugin-unused-imports";
import tsParser from "@typescript-eslint/parser";

// Lint rules that enforce the conventions in CLAUDE.md, so that a convention is
// a build error rather than something a reviewer has to remember. Anything that
// can be checked mechanically belongs here; CLAUDE.md keeps only the rules that
// need judgement.
//
// Two rules are scheduled rather than absent, and UPGRADE-PLAN.md owns them:
// `project/no-comments` and the per-feature layering zones both arrive in U9,
// once the comments have been migrated into names and PLAN.md and the features
// actually have layers to fence off.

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

// Every import is a Node subpath alias declared in package.json, even for a
// sibling, so every import line reads the same way and a violation is visible in
// the line rather than in the folder you happen to be looking at.
const NO_RELATIVE_IMPORTS = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        {
          group: ["./*", "../*"],
          message:
            "No relative imports — use the #alias declared in package.json, even for a sibling.",
        },
      ],
    },
  ],
};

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
];
