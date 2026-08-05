# job-finder — how the code here is written

Automated job search: collect → score → package → approve, with a Telegram bot
in front and a Gmail monitor behind. Personal data lives in gitignored files
(`profile/profile.yaml`, `config/settings.yaml`, `data/`, `out/`, `.env`); the
code stays generic so the repository can be shared.

This file is loaded before every session, so it holds only what has to be known
*before* the first edit. Four documents, one job each:

- **`README.md`** — what the bot is and how to run it. For someone arriving at
  the repository.
- **`PLAN.md`** — what the bot does and why: the pipeline, the settled
  decisions, what retries, the limits it works inside.
- **`CLAUDE.md`** — this file. Style, layering, testing, gates.
- **`TECH-DEBT.md`** — what is deliberately unfinished, each entry with the
  trigger that would make it worth doing. It is a to-do list, so an entry is
  deleted when done rather than ticked.

The dividing question is *would this still be true if the bot were rewritten in
Python?* If yes it belongs in `PLAN.md` — the Bot API's limits, the pipeline,
the schema. If no, it belongs here. **A fact lives where its reason lives; the
other file gets a pointer, never a retelling.** When the two disagree, `PLAN.md`
wins on behaviour and this file wins on style.

**This file has a line budget: 290.** That is what makes appending cost
something — when a new rule pushes it over, move an old paragraph into the file
it belongs to instead of raising the number. The number is high because there is
nowhere else to put a procedure yet; `.claude/skills/` is what brings it down.

## Code style

Anything a machine can check is a lint rule, not a paragraph — see
[What enforces what](#what-enforces-what). What is left needs judgement:

- **A file must read as a skeleton, not an implementation.** Opening it shows
  the idea before any detail: the exported function is a table of contents that
  names the steps and delegates. `src/features/mail/mailmon.ts`,
  `src/features/board/board.ts` and `src/features/setup/steps.ts` are the
  reference shape. A function that needs a comment to explain its sections is
  asking to be split.
- **A file name has to survive being read on its own.** An editor tab shows the
  basename without its folder, so `score-analysis.ts`, not `analysis.ts`;
  `callback-data.ts`, not `callback.ts`. Repeating the folder is the cheap price
  of that. `index.ts` promises a re-export, so logic never goes in one.
- **The same thing is called the same thing in every feature.** User copy is
  `copy.en.ts`, a stub for third-party code is named after that code
  (`imapflow.stub.ts`). Two files named `steps.ts` in two folders are two tabs a
  reader cannot tell apart.
- **Dispatch on a union with `switch`, never a chain of `if`.** Routes,
  categories and outcomes are closed unions: a `switch` makes the compiler check
  exhaustiveness, so adding a case becomes a compile error everywhere obliged to
  handle it. Keep `if` for guards and priority chains.
- **Prefer a discriminated union over a nullable plus a separate reason.** A
  form scan that can end four ways returns
  `{ kind: "failed"; reason } | { kind: "answered"; … }`, so the narrowing
  survives the call and the caller reads as one `switch`.
- **Keep functions pure where you can** — a function works off its arguments,
  not module-level state, and never mutates them; return a new value. Wiring
  belongs in a composition root, not inside the logic.
- **Separate semantically distinct blocks** with a single blank line so they do
  not visually merge.
- **A magic number gets a named `const`**, and the intent has to fit in the name
  (`POLL_RETRY_MS`, `SLUG_MAX_CHARS`); if it genuinely cannot, the explanation
  belongs in `PLAN.md`. Where the literal explains itself, write it — 
  `"YYYY-MM-DD HH:MM:SS".length` beats `19` and a comment.
- **No comments in `domain/` and `render/`** — a pure layer has to read as the
  idea, not as prose around it. Rename until the code says it, send a product
  fact to `PLAN.md`, and send a deliberate cost to `TECH-DEBT.md`. `io/` and
  `shared/` keep theirs: a platform note (why not `toISOString`, why a second
  IMAP client rather than a retry) has no home in either document, and forcing
  it into one would lose it.
- **No `console.*` for app logging** — take a scoped logger instead, with
  `const log = createLogger("scope")` from `#shared/logging/logger.ts`.
  `LOG_LEVEL` (debug|info|warn|error, default `info`) sets the threshold; raw
  `console.*` is for `scripts/` and for the logger itself.

`strict: true`, `noUncheckedIndexedAccess`, and **no `any`**. There is no build
step: `tsconfig.json` mirrors how Node actually runs the code.
`erasableSyntaxOnly` and `verbatimModuleSyntax` keep the source type-strippable
(no enums, no namespaces, `import type` for types), and
`allowImportingTsExtensions` matches the explicit `.ts` import paths.

## Everything a user can read lives in `copy.en.ts`

All copy the bot emits lives in the owning feature's `copy.en.ts`, referenced by
key. **No string literal a user can read may appear anywhere else** — not in a
handler, not in a Trello comment, and not as the separator a `render/` file
joins two of them with. That seam is what makes a second locale a small change,
and the `.en` in the filename names it.

**A copy function interpolates; it never decides.** Choosing between `1 search`
and `2 searches` is a `render/` job (`digest/render/search-tally.ts`) and the
copy function takes the finished fragment. The reason is mechanical: a decision
made inside the copy table is compared against itself, and no spec can catch it
breaking.

The one deliberate exception is the CV's own section headings
(`application/render/cv-html.ts`): they follow the *job's* language, chosen per
job by the tailoring, which is a different axis from the bot's interface
language.

## Architecture

**A feature is a folder you can delete.** Removing `features/digest/` must leave
the rest compiling; adding a feature must not require editing another one. This
was tested by deleting it: every remaining spec passed, and the only two compile
errors were in `run.ts` and `bot/io/scheduler.ts` — the composition roots, which
are the files allowed to know the roster.

```
src/
  run.ts                one search pass, end to end
  telegram-listener.ts  the bot (entry, thin)
  setup.ts              the wizard (entry, thin)
  features/
    sources/     collecting postings          (io: fetch)
    ingest/      one URL becomes a stored job (io: fetch)
    scoring/     score + routing              (io: claude-cli)
    application/ CV, letter, form answers     (io: claude-cli, playwright, chrome-pdf)
    board/       Trello cards                 (io: trello)
    digest/      run digest + daily report    (io: telegram)
    mail/        Gmail monitor                (io: imap)
    bot/         orchestration + approval UI  (io: telegram; may import features)
    setup/       the wizard's steps           (io: fs, exec)
  shared/
    config/ logging/ http/ parsing/ repository/ telegram/ trello/
    claude-cli/ chrome-pdf/ linkedin/ text/ timing/ jobs/ title-filter/
```

**Everything in `shared/` lives in a folder named after its subject**, including
the ones holding a single module plus its spec. A `platform/` or `infra/` bucket
would be the same vagueness the file names were just cured of.

**There are no relative imports in `src/`** — every specifier is a `#` alias,
even for a sibling, so every import line reads the same way. They are Node's own
subpath imports, declared in `package.json`: the only aliasing that survives
having no build step.

### Layers live inside a feature

Each feature has the same three, and imports point only **downward** — `io` may
reach `render` and `domain`, `render` may reach `domain`, `domain` reaches
nothing:

```
features/<name>/
  <name>-feature.ts  the composition root, where wiring is needed
  copy.en.ts         every string this feature shows a user
  domain/            the pure core — no framework, no I/O, no clock
  render/            state in, text out; still pure
  io/                the impure edge: fetch, IMAP, Playwright, spawn, Telegram
```

The edge is called `io/`, not `bot/`: here it is fetch, IMAP, Playwright or
Telegram depending on the feature, and there is already a feature *named* `bot`.
A layer folder exists only when the feature has something of that kind.

Purity and independence are **lint rules, not aspirations**, and every one of
them has been shown to fail on a deliberate violation. Specs and stubs sit
beside their subject, so a feature carries its own tests out of the door with
it.

### Two things live in one place on purpose

- **Retrying.** `shared/http/fetch-retry.ts` does all of it, and `PLAN.md` says
  which callers stay outside it and why. Note the two shapes are not
  interchangeable: a network error **throws**, a refusal from Telegram
  **resolves** as `{ ok: false }`.
- **Data access.** Features never touch the database; they depend on
  `shared/repository/repository-contract.ts` and call named domain methods.
  `sqlite-repository.ts` is the only file allowed to contain SQL or import the
  connection; the coercions (`column-values.ts`) and the row mappers
  (`row-records.ts`) stay out of it, because a file that imports the connection
  can only be tested against a real SQLite.

A feature reads through the instance — `jobs.byId(id)`, from
`#shared/repository/repository-instance.ts` — and never opens the database.

Reading a field off a document nobody typed — YAML a person wrote, JSON a model
returned — goes through `shared/parsing/parsed-values.ts`. Coerce, never assert.

### Platform differences

When behaviour differs per OS, write one file per platform behind a shared
interface and pick it in a single `index.ts` (`setup/autostart/` is the
pattern); a table of candidate paths (`setup/io/chrome.ts`) is the lighter
version. Only macOS is written blind — it has never run on a Mac — so its code
paths print the commands they run.

## Tests

- Specs sit next to the code as `*.spec.ts`, and **so do the stubs**.
- **Everything mockable has a stub, and specs use it instead of a hand-written
  fake** — everything in `shared/`. A stub exposes a `module` field typed
  `typeof import("…")`, so `vi.mock("#…", () => stub.module)` is the whole call
  site. This is not tidiness: a `vi.mock` factory is **untyped**, so an inline
  fake drifts from the real module in silence.
- **A fake never contains logic.** If it needs an `if`, a lookup or a loop to
  satisfy its caller, it has become a second implementation and the test passes
  because the fake works.
- **A spec tests one file, and everything that file imports is mocked.**
  Third-party code is never exercised in a unit — the one rule with no
  exceptions. An integration spec is written only when the seam between systems
  is itself under test, and is named `*.integration.spec.ts`. There is one.
- A spec that mocks anything must import its subject with a top-level
  `await import(...)`: `vi.mock` factories are hoisted above the `const`s that
  build the stubs.
- **A module-scope statement is a *static* mutant.** A spec that imports its
  subject once never re-evaluates those lines, so they survive whatever they are
  changed to. Rebuild the module per test with `vi.resetModules()` and a dynamic
  import.

## Checks

`README.md` lists what each npm script runs, in a table `docs:check` holds to
`package.json`. **Never put comment keys (`"// ...": "..."`) in
`package.json`** — the script name has to say what it does. Anything occasional
goes behind `scripts/tools.ts`, which lists itself when run with no argument.

**Everything a check writes goes under `reports/`** — coverage, mutation, and
Stryker's sandbox. One gitignored directory, and nothing about testing appears
next to the source.

### What enforces what

| Rule | Enforced by |
|---|---|
| No `any` | `project/no-any` |
| No comments in `domain/` and `render/` | `project/no-comments`, one zone per feature layer |
| Two blank lines after the last import | `project/blank-lines-after-imports` (autofixed) |
| A number must be named by a `const` | `project/named-numbers` |
| Braces on every `if`, `const` over `let` | `curly`, `prefer-const`, `no-var` |
| No `console.*` outside the logger (and `scripts/`) | `no-console` |
| No relative imports | `no-restricted-imports` |
| `domain/` and `render/` stay pure; imports point downward | `no-restricted-imports`, one zone per feature layer |
| A feature may not import another (except `bot`) | the same rule, one zone per feature |

**An alias ban must be written as a `regex`, never as a `group`.** A `group`
pattern is matched with gitignore syntax, where a line starting with `#` is a
*comment* — so every `#alias/**` ban is silently a rule that can never fire.
And **flat config replaces a rule rather than merging it**, so the most specific
block for a file must carry every pattern that should apply to it. Both of these
shipped wrong here first, in zones that looked clean because they never fired:
**a zone is not finished until a deliberate violation has been shown to fail the
lint.**

A `PostToolUse` hook lints each file as it is written, so a violation surfaces at
the edit instead of at the end of the turn.

### Finishing a phase

A phase is done when the code is *releasable*, not when it works. Four gates run
before the final commit — `npm run check`, coverage, mutation on the phase's
diff (`npm run test:mutation:changed`, breaks below 85%), and a smoke of
whatever entry point changed — and the numbers go in the commit message.

Three habits, each of which cost a phase to learn:

- **Settle every signature that crosses a layer before the first `Write`.**
  Re-deciding one afterwards costs every file that already spoke it.
- **A new path that bypasses an old one inherits its obligations.** Before
  replacing a call, list what the old path did *besides* the obvious thing — a
  cleanup, a sweep, a refusal — and say for each whether the new one still does
  it.
- **Read a gate's report; never re-run a gate to see its output again.**
  Everything lands under `reports/`.

**A surviving mutant is not automatically a missing test.** Check three things
first: a module-scope line that no test re-evaluates, an assertion looser than
it looks (`toThrow(/e{500}/)` passes on two thousand), or code that is genuinely
dead. `TECH-DEBT.md` lists the ones that survive on purpose.

## Configuration

Two files, one rule: **`profile/profile.yaml` says who you are and what you
want; `config/settings.yaml` says how the machine runs.** Each folder holds the
real (gitignored) file next to its `*.example.yaml` template, and neither ever
restates a fact from the other. `profile.yaml` is injected **verbatim** into the
scoring, CV and form-answer prompts, so operational noise stays out of it.

Secrets live in `.env`, gitignored, next to `.env.example` — the shareable
template, which must list every key the app reads. **Node loads the file, we do
not parse it**: `--env-file` on the start scripts means `loadEnv()` is a copy of
`process.env` and nothing else. Read it in one place,
`shared/config/env.ts`, and pass values down: no `process.env` in feature code.

CV, cover letter and form answers use **only** facts from `profile.yaml` — never
invent technologies, numbers, or responsibilities.
