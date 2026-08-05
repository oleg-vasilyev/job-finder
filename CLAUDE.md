# job-finder — project rules

Automated job-search pipeline (collect → score → package → approve, plus a
Telegram bot and a Gmail monitor). Personal data lives in gitignored files
(`profile/profile.yaml`, `config/settings.yaml`, `data/`, `out/`, `.env`); the code
itself stays generic so the repo can be shared.

> **An upgrade is in progress.** [`UPGRADE-PLAN.md`](UPGRADE-PLAN.md) takes this
> project to the FoolProof standard — layered features with a pure core, a spec
> beside every file, lint rules instead of prose. Read it before starting work:
> it says which phase is next, and several rules below are scheduled to change
> (imports become `#` aliases, comments are migrated out, `integrations/`
> dissolves into `shared/`). This file is rewritten in the plan's last phase.

## Code style

- **Two blank lines** after the last import, before the first statement.
- **Never write an `if` without braces** — always `if (cond) { ... }`, even
  for a one-line body.
- **Separate semantically distinct blocks** with a single blank line so they
  don't visually merge (e.g. a `.map(...)` that builds one value, then the
  `const` that starts the next step).
- **Keep functions pure where you can** — a function should work off its
  arguments, not reach up into module-level state (`config`, singletons, mutable
  module variables). Pass the data in; let the caller decide where it comes
  from. Wiring belongs in the composition root (`run.ts`, the entry files, the
  `if (import.meta.url === ...)` dev block), not inside the logic.
- **No magic numbers** — name them with a `const` and a short comment on intent.
- **No `console.*` for app logging** — use the scoped logger from
  `src/shared/logging/logger.ts`:

  ```ts
  import { createLogger } from "#shared/logging/logger.ts";

  const log = createLogger("scope");
  log.info("...");   // debug | info | warn | error
  ```

  `LOG_LEVEL` (debug|info|warn|error, default `info`) sets the threshold.
  Raw `console.*` is fine only in `scripts/` dev utilities.

## npm scripts

**Never put comment keys (`"// ...": "..."`) in `package.json`.** The script
name has to say what the script does on its own.

Keep the list short — it is the first thing a new user reads. Only what someone
runs regularly belongs there:

```
setup   start   search   tools   check   lint   lint:fix   typecheck
test    test:unit   test:watch   test:coverage
test:mutation   test:mutation:changed
```

Everything occasional (single pipeline stages, one-job fixes, test messages)
goes behind `scripts/tools.ts`, which lists itself when run with no argument.
Adding a tool means one line in its table, not a new npm script.

## Platform differences

The project runs on Windows and macOS. Keep `process.platform` checks out of
feature code: when behaviour differs per OS, add one file per platform behind a
shared interface and pick the implementation in a single `index.ts`
(`src/features/setup/autostart/` is the pattern). A lookup table of candidate
paths, like `chrome.ts`, is the lighter version of the same idea.

Only macOS support is written blind — it cannot be tested from the Windows dev
machine — so its code paths print the commands they run.

## Checks

- `npm run lint` / `npm run lint:fix` — ESLint (unused imports, braces). A
  `PostToolUse` hook lints each file as it is written, so a violation surfaces
  at the edit; the Stop hook applies fixes automatically.
- `npm run typecheck` — `tsc --noEmit`, `strict` plus `noUncheckedIndexedAccess`.
- `npm run test` — vitest. A spec sits next to the code as `*.spec.ts`, tests
  one file, and mocks everything that file imports.
- `npm run check` — all three. **Keep it at zero errors.**
- `npm run test:coverage`, `npm run test:mutation:changed` — the release gates,
  run when a phase is closed rather than on every edit. Mutation runs over the
  phase's diff against `origin/main`; the full run happens once before a tag.

Everything a check writes goes under `reports/`, which is gitignored whole.
Read a gate's report there rather than re-running the gate to see its output.

There is no build step: `tsconfig.json` mirrors how Node actually runs the
code. `erasableSyntaxOnly` and `verbatimModuleSyntax` keep the source
type-strippable (no enums, no namespaces, `import type` for types), and
`allowImportingTsExtensions` matches the explicit `.ts` import paths.

## Architecture

Imports point only **downward** — never sideways or up:

```
entry (src/run.ts, src/telegram-listener.ts, src/setup.ts)
  → features/*  →  integrations/* + shared/*  →  (nothing)
```

- `shared/`       — infra used everywhere: env, config, db, repository, types, columns, http, logger,
                    title-filter
- `integrations/` — thin clients for external services: trello, telegram, claude, chrome-pdf
- `features/`     — one folder per capability: sources, ingest, scoring, board,
                    application, mail, digest, bot, setup

Keep cross-feature imports rare and one-directional. Current ones:
`mail` → `ingest` (shared LinkedIn parser), and `bot`, which is the
orchestration layer behind the Telegram entry and composes the other
features (ingest, scoring, board, application, mail) by design.

Entry files stay thin and declarative — they name the steps, never the
implementation (see `run.ts` and `telegram-listener.ts`).

## Data access

Features never touch the database. They depend on the **repository interface**
(`shared/repository/types.ts`) and call named domain methods:

```ts
import { jobs } from "../../shared/repository/index.ts";

const job = jobs.byId(id);
jobs.setStatus(id, "applied");
```

- `shared/repository/connection.ts` — connection + schema only.
- `shared/repository/sqlite.ts` — the **only** file allowed to contain SQL or
  import `db`. Adding a query means adding a method here and to the interface.
- `shared/repository/index.ts` — the composition point that binds the interface
  to the SQLite implementation.

No raw SQL, no `db.prepare`, and no knowledge of column names outside the
repository. Swapping storage engines should mean writing one new file.

## Configuration

Two files, one rule: **`profile/profile.yaml` says who you are and what you
want; `config/settings.yaml` says how the machine runs.** Each folder holds the
real (gitignored) file next to its `*.example.yaml` template.

- `profile.yaml` is the only place to state your stack, target roles and city.
  It is injected **verbatim** into the scoring / CV / form-answer prompts, so
  keep operational noise (paths, models, thresholds) out of it.
- `settings.yaml` holds models, thresholds, the ATS watchlist and the Chrome
  path. Search keywords and the title pre-filter are *derived* from
  `profile.targets` — set `include`/`exclude` to replace the derived lists, or
  `extraInclude`/`extraExclude` to extend them.

Never restate the same fact in both files.

## Data integrity

CV / cover-letter / form answers use **only** facts from `profile.yaml` —
never invent technologies, numbers, or responsibilities.
