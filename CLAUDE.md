# job-finder — how the code here is written

Automated job search: collect → score → package → approve, with a Telegram bot
in front and a Gmail monitor behind. Personal data lives in gitignored files
(`profile/profile.yaml`, `config/settings.yaml`, `data/`, `out/`, `.env`); the
code stays generic so the repository can be shared.

This file is loaded before every session, so it holds only what has to be known
*before* the first edit. Anything needed for one specific job lives in a skill:

| Doing this | Read |
|---|---|
| Adding a feature folder | `add-a-feature` skill |
| Adding a query | `add-repository-method` skill |
| Writing or changing a spec | `write-a-spec` skill |
| Closing a phase, running the gates | `finish-phase` skill |
| Writing or changing any document | `write-a-doc` skill |
| Anything inside `e2e/` | [`e2e/README.md`](e2e/README.md) |

Four documents, one job each:

- **`README.md`** — what the bot is and how to run it. For someone arriving at
  the repository.
- **`PLAN.md`** — what the bot does and why: pipeline, decisions, retries, limits.
- **`CLAUDE.md`** — this file. Style, layering, testing, gates.
- **`TECH-DEBT.md`** — what is deliberately unfinished, each entry with its
  trigger. A to-do list: an entry is deleted when done, never ticked.

The dividing question is *would this still be true if the bot were rewritten in
Python?* If yes it belongs in `PLAN.md` — the Bot API's limits, the pipeline,
the schema. If no, it belongs here. **A fact lives where its reason lives; the
other file gets a pointer, never a retelling.** When the two disagree, `PLAN.md`
wins on behaviour and this file wins on style.

**This file has a line budget: 285.** That is what makes appending cost
something — when a new rule pushes it over, move an old paragraph into the file
it belongs to instead of raising the number — a procedure goes to a skill, a
behaviour to `PLAN.md`, a deliberate gap to `TECH-DEBT.md`.

## Code style

Anything a machine can check is a lint rule, not a paragraph — see
[What enforces what](#what-enforces-what). What is left needs judgement:

- **A file must read as a skeleton, not an implementation.** Opening it shows
  the idea before any detail: the exported function is a table of contents that
  names the steps and delegates — `mail/mailmon.ts`, `board/board.ts` and
  `setup/steps.ts` are the shape. A function needing a comment to explain its
  sections is asking to be split.
- **A file name has to survive being read on its own.** An editor tab shows the
  basename without its folder, so `score-analysis.ts`, not `analysis.ts`;
  `callback-data.ts`, not `callback.ts`. Repeating the folder is the cheap price
  of that. `index.ts` promises a re-export, so logic never goes in one.
- **A name says what is inside, not what the file is about.** The test is cold:
  shown only the basename, guess the exports. A topic name passes the rule above
  and fails this one — `mail-states.ts` predicts the tables in it, where
  `mail.ts` would predict nothing.
- **The same thing is called the same thing in every feature.** User copy is
  `copy.en.ts`, a stub for third-party code is named after that code
  (`imapflow.stub.ts`); two files named `steps.ts` are two tabs alike.
- **A closed set of states is declared once, in a `*-states.ts` table**, and
  read from it everywhere — `MailCategory.Interview`, never `"interview"`. A
  literal spelled a second time is a rename the compiler cannot follow.
  `project/named-states` enforces it; a table lives in `domain/`, or in
  `shared/` when two features speak it. Keep it out of a module specs mock: the
  stub would import the very module the mock replaces. **The repository contract
  types these too** — `setStatus(id, status: JobStatus)`, not `string` — so a
  status spelled by hand cannot compile, and the SQL that compares against one
  interpolates the table rather than quoting a literal. Typing it is what found
  `"board"`, a status nothing has ever written, in eight spec fixtures.
- **Dispatch on a union with `switch`, never a chain of `if`.** Routes,
  categories and outcomes are closed unions: a `switch` makes the compiler check
  exhaustiveness, so adding a case becomes a compile error everywhere obliged to
  handle it. Keep `if` for guards and priority chains.
- **Prefer a discriminated union over a nullable plus a separate reason.** A
  form scan that can end four ways returns `{ kind: FormScan.Failed; reason }`
  and friends, so the narrowing survives the call and the caller is one `switch`.
- **Keep functions pure where you can** — a function works off its arguments,
  not module-level state, and never mutates them; return a new value. Wiring
  belongs in a composition root, not inside the logic.
- **Separate semantically distinct blocks** with a single blank line so they do
  not visually merge.
- **A magic number gets a named `const`**, and the intent has to fit in the name
  (`POLL_RETRY_MS`, `SLUG_MAX_CHARS`); if it genuinely cannot, the explanation
  belongs in `PLAN.md`. Where the literal explains itself, write it:
  `"YYYY-MM-DD HH:MM:SS".length` beats `19` and a comment.
- **No comments in `src/` and `scripts/`** — naming carries the intent. Rename
  until the code says it; send a product fact to `PLAN.md`, a deliberate cost to
  `TECH-DEBT.md`, a convention here. A test case's rationale belongs in its
  `it()` name, the line read when it fails. Config files and the `.ps1`
  launchers are exempt: a compiler flag, or why a task must not stop on
  battery, has nowhere else to live. Scoping the ban to the pure layers was
  tried first and the excuse covered a fifth of what it exempted.
- **No `console.*` for app logging** — take a scoped logger instead, with
  `const log = createLogger("scope")` from `#shared/logging/logger.ts`.
  `LOG_LEVEL` (debug|info|warn|error, default `info`) sets the threshold; raw
  `console.*` is for `scripts/` and for the logger itself.

`strict: true`, `noUncheckedIndexedAccess`, and **no `any`**. There is no build
step: `tsconfig.json` mirrors how Node actually runs the code, and each flag
that costs the source something says why in a comment beside it.

## Everything a user can read lives in `copy.en.ts`

All copy the bot emits lives in the owning feature's `copy.en.ts`, referenced by
key. **No string literal a user can read may appear anywhere else** — not in a
handler, not in a wizard step, not in a Trello comment, and not as the separator
a `render/` file joins two of them with. That seam is what makes a second locale
a small change, and the `.en` in the filename names it. The **CV's own headings
are the exception**: their language is the job's, not the bot's, so they live in
`cv-headings.ts` keyed by `CvLanguage` and carry both.

**A copy function interpolates; it never decides** — the `add-a-feature` skill
says why, and names the one deliberate exception.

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
    config/ logging/ http/ parsing/ repository/ telegram/ trello/ pipeline/
    claude-cli/ chrome-pdf/ linkedin/ text/ timing/ jobs/ title-filter/ prompting/
```

**When a layer holds files serving more than one thing, each gets a subfolder
named after that thing** — `bot/io/chat/` is what the player types and taps at,
`bot/io/warnings/` is being told something broke; the scheduler stays at the
root because it uses both. `docs:check` fails a layer above nine files, which is
crowding rather than a real limit: the fix is always a named subfolder, never a
bigger number. Two ways to get the name wrong, both cheap to make — a bucket
(`helpers/`, `common/`) is the vagueness the file names were cured of, and a
**process** name is worse than it looks, because `dispatching/` reads fine to
whoever just split the folder and tells everybody else nothing.

**Everything in `shared/` lives in a folder named after its subject**, including
the ones holding a single module plus its spec. A `platform/` or `infra/` bucket
would be the same vagueness the file names were just cured of.

**There are no relative imports in `src/` or `scripts/`** — every specifier is a
`#` alias, even for a sibling, so every import line reads the same way. They are
Node's own subpath imports, declared in `package.json`: the only aliasing that
survives having no build step.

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
- **Data access.** Features never touch the database; they read through
  `jobs.byId(id)` on `#shared/repository/repository-instance.ts` and call named
  domain methods. `sqlite-repository.ts` is the only file allowed to contain SQL
  or import the connection — the `add-repository-method` skill says what else
  changes with it, and why.

Reading a field off a document nobody typed — YAML a person wrote, JSON a model
or an API returned — goes through `shared/parsing/parsed-values.ts`. Coerce,
never assert. **A shape that arrives more than once gets a named coercion**
beside the client that fetches it (`trello-answers.ts`), so the cast lives in
one file with a spec rather than at every call site.

## Tests

Four facts shape the source tree; the rest is the `write-a-spec` skill.

- Specs sit beside the code as `*.spec.ts`, and **so do the stubs** and the
  `*.fixture.ts` builders for a record more than one spec needs.
- **Everything mockable has a stub, and specs use it instead of a hand-written
  fake** — everything in `shared/`, and every feature entry point. A `vi.mock`
  factory is untyped, so an inline fake drifts in silence.
- **A spec tests one file, and everything that file imports is mocked.**
  Third-party code is never exercised in a unit — the one rule with no
  exceptions. So a fact belonging to the dependency can only live in an
  `*.integration.spec.ts`; the `write-a-spec` skill has the list and the bar.
- **`e2e/` is outside all of this** — its own config, no imports from `src/`, and
  `npm run e2e` the only way in. Not a gate yet. [`e2e/README.md`](e2e/README.md).

## Checks

`README.md` lists what each npm script runs, in a table `docs:check` holds to
`package.json`. **Never put comment keys (`"// ...": "..."`) in `package.json`**
— the script name has to say what it does, and anything occasional goes behind
`scripts/tools.ts`.

**Everything a check writes goes under `reports/`** — coverage, mutation, and
Stryker's sandbox. One gitignored directory, and nothing about testing appears
next to the source.

### What enforces what

| Rule | Enforced by |
|---|---|
| No `any` | `project/no-any` |
| No comments in `src/` and `scripts/` | `project/no-comments` |
| Two blank lines after the last import | `project/blank-lines-after-imports` (autofixed) |
| A number must be named by a `const` | `project/named-numbers` |
| A state is read from its table, never spelled again | `project/named-states` |
| A layer folder stays under ten files | `docs:check` |
| Braces on every `if`, `const` over `let` | `curly`, `prefer-const`, `no-var` |
| No `console.*` outside the logger (and `scripts/`) | `no-console` |
| No relative imports | `no-restricted-imports` |
| `domain/` and `render/` stay pure; imports point downward | `no-restricted-imports`, one zone per feature layer |
| A feature may not import another (except `bot`) | the same rule, one zone per feature |

The zones are the valuable ones, and **a zone is not finished until a deliberate
violation has been shown to fail the lint** — seven of nine here once linted
clean while being incapable of firing. The two ways that happens, and how to
prove a new zone, are in the `add-a-feature` skill.

A `PostToolUse` hook lints each file as it is written, so a violation surfaces at
the edit instead of at the end of the turn.

### Finishing a phase

A phase is done when the code is *releasable*, not when it works. Six gates run
before the final commit and their numbers go in the commit message; the last two
judge the diff and then the *process*, because a lesson left in the conversation
dies at the next compaction. The **`finish-phase` skill** is the procedure, with
a `phase-reviewer` subagent and a `retrospective` skill for those two.

**A surviving mutant is not automatically a missing test** — the `write-a-spec`
skill has the three usual causes, and `TECH-DEBT.md` lists the ones that survive
on purpose.

## Configuration

Two files, one rule: **`profile/profile.yaml` says who you are and what you
want; `config/settings.yaml` says how the machine runs.** Each folder holds the
real (gitignored) file next to its `*.example.yaml` template, and neither ever
restates a fact from the other. `profile.yaml` is injected **verbatim** into the
scoring, CV and form-answer prompts, so operational noise stays out of it.

Secrets live in `.env`, gitignored, next to `.env.example` — the shareable
template, which must list every key the app reads. **Node loads the file, we do
not parse it**: `--env-file` on the start scripts means `loadEnv()` is a copy of
`process.env` and nothing else. The hand-rolled reader that used to live there
let a run see values the command that started it never asked for. Read it in one
place, `shared/config/env.ts`, and pass values down: no `process.env` in feature
code. **`rootDir` is where the code is; `homeDir` is where this installation's
files are** — config, profile, database, packages; `JOB_FINDER_HOME` moves the
second without the first, and `.env` stays put because it names the home.
