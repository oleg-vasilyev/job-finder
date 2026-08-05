# job-finder — upgrade plan to the FoolProof standard

Written 2026-08-05. This is a to-do document, like a TECH-DEBT list: a phase's
section is **deleted when the phase's commit lands**, and the whole file is
deleted when the last one does. It is written for an agent that starts cold:
every phase names its files, its signatures, and its gate.

The goal is to bring this repository to the state FoolProof
(`D:\Temp\FoolProof`) reached: layered features with a pure core, a spec beside
every file, lint rules instead of prose, gated releasable phases, and four
documents that each do one job. FoolProof started from *this* project's
conventions and then went further; this plan carries the improvements back.

**FoolProof is the reference implementation for every mechanism named here.**
When a phase says "port X", open FoolProof's version of X and adapt — do not
reinvent it. That applies to `eslint.config.js`, `scripts/check-docs.ts`,
`scripts/mutate-changed.ts`, the Stryker config, the stub pattern, and the
skills.

## Where the project stands

~4,150 lines under `src/`, working in production (the bot runs on this machine
under autostart, against the real `data/jobs.db`). The gap to the standard:

| Area | job-finder today | FoolProof standard |
|---|---|---|
| Tests | **None.** No vitest, no specs, no stubs | Spec beside every file, stubs beside their subject, mutation-tested |
| Imports | Relative (`../../shared/…`) | `#` subpath aliases only, declared in `package.json` |
| Layers | Flat feature files mixing I/O, prompts, decisions | `domain/` (pure) → `render/` (pure text) → edge (impure), lint-enforced |
| Lint | Braces + unused imports only | Import-direction zones, no-comments, named numbers, no `console.*`, proven-to-fire zones |
| Env | Hand-rolled `.env` parser (the exact bug class FoolProof documented and killed) | `--env-file`, `loadEnv(source = process.env)` |
| Module state | Import-time file reads (`config.ts`, `score.ts`, `telegram.ts`), module-level timers | Composition root wires; logic is pure |
| Copy | User-visible strings inline in handlers | `copy.en.ts` per feature, referenced by key |
| Docs | README + PLAN + CLAUDE, drifting by hand | Four docs with one job each, `docs:check` enforcing links, script table, line budget |
| Process | Commits when it works | Five gates per phase: check, coverage ≥70%, mutation ≥85% on diff, review, retrospective |
| `any` | `callTelegram` returns `any`; casts in `config.ts` | `strict` and no `any` |

## Settled decisions — where copying FoolProof blind would be wrong

These were decided while writing this plan so no phase re-litigates them.

1. **`integrations/` dissolves into `shared/`.** FoolProof has no integrations
   layer; everything in `shared/` lives in a folder named after its subject.
   Target: `shared/telegram/`, `shared/trello/`, `shared/claude-cli/`,
   `shared/chrome-pdf/`, `shared/http/`. The import direction becomes simply
   `entry → features → shared → nothing`.
2. **The impure layer inside a feature is named `io/`, not `bot/`.** FoolProof's
   features all face Telegram, so its edge layer is `bot/`. Here the edge is
   fetch, IMAP, Playwright, `spawnSync`, or Telegram depending on the feature —
   and there is already a feature *named* `bot`. Same semantics, honest name.
   The layer rule is unchanged: `io` may reach `render` and `domain`, `render`
   may reach `domain`, `domain` reaches nothing.
3. **Prompts are `render/`, not copy.** A prompt is text built from state —
   exactly render's shape (state in, string out, pure). `copy.en.ts` is only
   for strings a *user* reads: Telegram messages, button captions, digest text.
4. **The `bot` feature is a second composition root.** It orchestrates ingest,
   scoring, board, application and mail by design — that is its job, the same
   job `main.ts` does in FoolProof. It keeps the right to import other
   features; every other cross-feature import is banned by lint. The one other
   such import today, `mail → ingest` (the shared LinkedIn parser), dies in
   phase U5 by moving that parser to `shared/linkedin/`.
5. **The no-comments rule arrives last, not first.** job-finder's comments
   carry real intent (the pipeline-ordering comment in `run.ts`, the derivation
   story in `config.ts`). Each one must be *migrated* — into a name, a `const`,
   or a `PLAN.md` paragraph — not deleted. That is judgement work and its
   destination is the docs, so it lands in the docs phase (U9), and the
   `project/no-comments` lint rule switches on only then. Until then, new code
   follows the new rule; old comments stay put.
6. **Behaviour does not change.** This is a quality upgrade of a working
   product. Any phase that would alter what the bot sends, scores, or stores
   has left its scope. The known behaviour-shaped items (async `askClaude`,
   API-key mode, log rotation, Linux autostart, profile-from-CV) stay in
   `PLAN.md` → Open and move to `TECH-DEBT.md` in U9.

## Target tree

```
src/
  run.ts                    one radar pass (entry, thin)
  telegram-listener.ts      the bot (entry, thin)
  setup.ts                  the wizard (entry, thin)
  features/
    sources/                collecting postings          (io: fetch)
    ingest/                 one URL becomes a stored job (io: fetch)
    scoring/                score + routing              (io: claude-cli)
    application/            CV, letter, form answers     (io: claude-cli, playwright, chrome-pdf)
    board/                  Trello cards                 (io: trello)
    digest/                 run digest + daily report    (io: telegram)
    mail/                   Gmail monitor                (io: imap)
    bot/                    orchestration + approval UI  (io: telegram; may import features)
    setup/                  the wizard's steps           (io: fs, exec)
  shared/
    config/                 env.ts, derive-config.ts (pure), config-instance.ts
    logging/                logger.ts
    http/                   fetch-retry.ts
    repository/             repository-contract.ts, sqlite-repository.ts,
                            repository-instance.ts, connection.ts,
                            column-values.ts, row-records.ts
    telegram/  trello/  claude-cli/  chrome-pdf/  linkedin/
```

Each feature: `<feature>-feature.ts` at the root where wiring is needed,
`copy.en.ts` where a user reads anything, then `domain/`, `render/`, `io/` —
a layer folder exists only when the feature has something of that kind.

## Rules that hold through every phase

- **The bot stays releasable at every phase boundary.** It runs live on this
  machine; a phase ends with `npm run check` green and a manual smoke
  (`npm run tools` stage commands still work, the listener starts).
- **`data/`, `out/`, `.env`, the DB schema and every YAML contract are
  untouchable.** No migration, no renamed keys, no moved files a user filled in.
- **One phase = one session = one commit**, gates run before it, numbers in the
  commit message (`check ✓, coverage NN%, mutation NN% on diff`).
- **Settle every signature that crosses a layer before the first `Write`** of a
  phase — each phase below lists the signatures it must fix first.
- **Mutation runs on the phase's diff** (`test:mutation:changed`), the full run
  happens once, in U10. Read a gate's report under `reports/`; never re-run a
  gate to see its output again. The upgrade lives on the branch
  `upgrade/foolproof-standard`, so run the gate as
  `MUTATE_AGAINST=HEAD npm run test:mutation:changed` — the script's default
  baseline (`origin/main`) would re-mutate every phase that came before.
- **The gate mutates the changed files that have a spec beside them**, and
  prints how many it skipped for having none. U1 exposed why: it touched 43
  files' import lines, 40 of which had no spec, so the gate would have scored a
  phase that changed no behaviour against tests nobody had written yet. A file
  with no spec scores zero and says nothing the coverage report has not already
  said — *whether* a file has a spec is the coverage gate's question, and *how
  good* that spec is, is mutation's. The filter stops removing anything once
  every file has its spec, so it converges on FoolProof's gate rather than
  weakening it permanently.
- **Spec transcription goes to a subagent on a cheaper model** once the design
  is settled; the brief must be complete because the agent starts cold.
- Specs follow FoolProof's rules verbatim: a spec tests one file, everything it
  imports is mocked, stubs sit beside their subject and expose a `module` field
  typed `typeof import("…")`, a fake never contains logic, integration specs
  exist only where the seam itself is under test.

## Phases

Estimated sizes are lines-touched, to argue a phase down before starting it.
U6/U7 may merge if U6 comes in small; nothing else should.

### U2 — Env and config become pure (~300 lines)

Signatures to settle first: `loadEnv(source?: Record<string, string |
undefined>): Env`, `deriveConfig(settings: unknown, profile: unknown): Config`.

- Kill the hand-rolled `.env` reader — the exact mechanism FoolProof documented
  as a production hazard (a key missing from the file gets inherited instead of
  missing). `--env-file=.env` goes on `start`/`search`/`setup` scripts;
  `loadEnv` becomes a typed copy of its `source` argument. The setup wizard
  still *writes* `.env` (`features/setup/env-file.ts`) — writing is fine,
  parsing is not. Check whether setup re-reads keys it just wrote within the
  same process; if it does, it re-reads the file explicitly there, as the one
  documented exception, since `--env-file` is snapshot-at-start.
- Split `shared/config.ts` (137 lines of module-scope derivation, all
  untestable today): `derive-config.ts` — pure, takes parsed YAML values,
  returns the config object; `config-instance.ts` — reads the two YAML files
  once and calls it. Features keep importing the instance; the logic becomes
  spec-able.
- Remove the remaining import-time reads: `score.ts` reads `profile.yaml` at
  module scope — the profile text becomes an argument to the prompt builder
  (full fix lands in U6; here it moves to a lazy read so the module is
  importable in a spec).
- Specs: `derive-config` (the derivation rules: include/exclude vs extra*,
  management detection, defaults), `loadEnv`/`requireEnv`.
- Gate: check green, coverage of `shared/config/` ≥90%.

### U3 — Repository layer to the reference shape (~400 lines)

Signatures to settle first: none change — the contract in
`shared/repository/types.ts` is already right; it is renamed, not redesigned.

- Renames: `types.ts` → `repository-contract.ts`, `index.ts` →
  `repository-instance.ts` (composition only — it already is), `sqlite.ts` →
  `sqlite-repository.ts`.
- Extract from `sqlite-repository.ts` what does not need a live connection:
  column coercions → `column-values.ts`, row mappers → `row-records.ts`. This
  split is what took FoolProof's layer from 90% to 98% mutation score — the
  file that imports the connection can only be tested against a real SQLite.
- Specs: units for `column-values` and `row-records`;
  `sqlite-repository.integration.spec.ts` against a real temp-file SQLite
  exercising every contract method (schema comes from `connection.ts`).
- Adapt FoolProof's `add-repository-method` skill into `.claude/skills/`.
- Gate: check green, repository layer mutation ≥85%.

### U4 — External clients into `shared/`, with stubs (~500 lines)

Signatures to settle first: `createTelegramClient({ token, chatId }): TelegramClient`
(the module-level `loadEnv()` in `telegram.ts` dies; entries construct the
client and pass it down), and the equivalent factories for Trello and the
Claude CLI wrapper.

- Move `integrations/telegram.ts` → `shared/telegram/telegram-client.ts`,
  `trello.ts` → `shared/trello/trello-client.ts`, `claude.ts` →
  `shared/claude-cli/claude-cli.ts`, `chrome-pdf.ts` →
  `shared/chrome-pdf/chrome-pdf.ts`. `shared/columns.ts` goes with them, to
  `shared/trello/board-columns.ts` — it is the Trello board's column contract
  and the last loose file in `shared/`. Delete the `#integrations/*` alias.
- Type the Telegram envelope: `callTelegram` returns `any` today, and every
  caller reads `.ok` off it unchecked. This is the phase that owes the `any`
  kill for `shared/`; U2, U5 and U6 owe the same for their own files, and U9
  turns the rule on once there is nothing left for it to find.
- One retry policy: `shared/http/fetch-retry.ts` already centralises retries
  for the sources. Audit every other outgoing call (Telegram, Trello) and
  either route it through the same helper or record in `PLAN.md` why it does
  not retry (`getUpdates` long-poll must not, for instance). No call site may
  hand-roll a retry — FoolProof's rule, enforced by there being one helper.
- Stubs: `telegram-client.stub.ts`, `trello-client.stub.ts`,
  `claude-cli.stub.ts`, `chrome-pdf.stub.ts`, `fetch-retry.stub.ts` — each
  beside its subject, `module` field typed `typeof import("…")`.
- Specs for each client with `fetch`/`spawnSync` mocked: URL building, payload
  shape, error envelope handling, the 4000-char truncation.
- Gate: check green, `shared/` coverage ≥80%, mutation on diff ≥85%.

### U5 — Sources and ingest (~600 lines)

The parsers are the most valuable test targets in the project: pure
input→output, fed by hostile external data.

- Per source, split parsing from fetching: `domain/` gets the HTML/JSON → job
  mappers (`linkedin-guest`, `remotive`, `remoteok`, `ats`), `io/` gets the
  fetch loops. `collect.ts`'s dedup/fingerprint decisions go to `domain/`;
  `registry.ts` stays the feature's composition table.
- The LinkedIn job-page parser (`ingest/linkedin-job.ts`) moves to
  `shared/linkedin/` — it is the parser both `ingest` and `mail` need, and the
  `mail → ingest` import dies with the move.
- Specs from captured fixtures: one real-shaped payload per source checked into
  the spec folder (sanitised), plus the malformed cases (empty list, missing
  fields, foreign markup). The title filter's application point gets a spec at
  the seam.
- Gate: check green, `features/sources/` + `features/ingest/` `domain/`
  coverage ≥85%, mutation on diff ≥85%.

### U6 — Scoring and application (~500 lines)

Signatures to settle first: `buildScoringPrompt(profileText: string, jobs:
ScorableJob[]): string`; the routing decision `routeScore(score: number,
thresholds: Thresholds): "scored" | "archived"`.

- `scoring/`: prompt builder → `render/scoring-prompt.ts` (pure — profile text
  is an argument, the module-scope `readFileSync` dies); score→status routing →
  `domain/`; the batch loop calling `claude-cli` → `io/`.
- `application/`: `cv-html.ts` → `render/` (pure HTML string — it already is
  one, this is a move); prompt builders for letter and form answers →
  `render/`; PDF rendering and Playwright form scanning → `io/`.
- Specs: prompt builders (structure assertions: profile injected verbatim,
  batch fields present, description truncated at the named const), routing
  against threshold edges, CV HTML against a fixture profile.
- Gate: check green, mutation on diff ≥85%.

### U7 — Board, digest, mail (~450 lines)

- `board/`: card description building → `render/`, Trello calls → `io/`,
  column-routing decisions → `domain/`.
- `digest/`: message texts → `render/` + `copy.en.ts`; "is the daily report
  due" becomes a pure function of (now, lastSent) in `domain/` with the clock
  passed in.
- `mail/`: reply classification (rejection / interview / question) and the
  message-to-job matching → `domain/`; IMAP connection handling → `io/`.
  `mailmon.ts` at 294 lines is the file the skeleton rule was written for —
  the exported entry becomes a table of contents.
- Copy rule lands for these features: every user-visible string into the
  owning `copy.en.ts`, referenced by key; counts behind functions.
- Specs: classification against fixture emails, digest rendering, due-time
  edges.
- Gate: check green, mutation on diff ≥85%.

### U8 — The bot feature, then setup (~600 lines; the riskiest phase)

This is the live surface — it goes last among features, when every dependency
already has a stub.

- `bot/`: callback data (`action:jobId`) gets a codec in `domain/`
  (encode/decode, FoolProof's `callback-data-codec` pattern); the text-route
  table's match rules → `domain/`; message texts and keyboards → `render/` +
  `copy.en.ts`; the long-poll loop, timers and `pending-cancel` state move
  into a scheduler object built by `telegram-listener.ts` — the module-level
  `let offset` / `lastBoardCheck` variables die.
- `setup/`: the step engine (ordered steps, stop-at-first-blocker, resume) is
  pure sequencing over a step contract; the step *actions* (fs, exec, network
  probes) stay `io/`. The autostart per-platform pattern is already right —
  keep it. macOS code paths stay blind and keep printing their commands.
- Specs: codec round-trip, route matching, scheduler due-times with a fake
  clock, step sequencing with stubbed actions, dispatch with the Telegram stub.
- Gate: check green, mutation on diff ≥85%, **manual smoke on the live bot**
  (send `/help`, press one card button) before the commit.

### U9 — Lint zones proven, comments migrated, docs to shape (~doc-heavy)

- Switch on `project/no-comments` and `@typescript-eslint/no-explicit-any` (the
  latter needs `@typescript-eslint/eslint-plugin`, which the project does not
  have yet). Both are deliberately last: every `any` is a parsed-JSON or
  parsed-YAML shape whose narrowing belongs to the phase that rewrites its
  file, and turning the rule on before those phases would have made U1 pay for
  U2, U4, U5 and U6.
- Encode the layer rules as `no-restricted-imports` zones: per-feature
  `domain` reaches nothing, `render` only `domain`, `io` downward only;
  features may not import each other — with the single exemption zone for
  `bot`. **A zone is not finished until a deliberate violation has been shown
  to fail the lint** — FoolProof shipped two that never fired; prove every
  zone and note the proof in the phase notes.
- The deletability check: delete `features/digest/` in a scratch branch — only
  entries and `bot` may fail to compile. Fix what else breaks.
- Migrate every comment in `src/` and `scripts/`: into a name, a named
  `const`, or a `PLAN.md` paragraph (the `run.ts` ordering story, the
  `config.ts` derivation story, the dispatch first-run-delay rationale are
  `PLAN.md` material). Then switch on `project/no-comments`. Config files stay
  exempt.
- Docs: rewrite `CLAUDE.md` to FoolProof's shape (style, layering, testing,
  gates — with a line budget); create `TECH-DEBT.md` and move `PLAN.md` → Open
  items that are debt, each with its trigger; align `README.md`'s script table;
  port `scripts/check-docs.ts` and add `docs:check` to `check`.
- Adapt the remaining skills into `.claude/skills/`: `write-a-spec`,
  `add-a-feature`, `write-a-doc`, `finish-phase` (with its five gates and the
  phase-reviewer subagent definition in `.claude/agents/`).
- Gate: check green including `docs:check`.

### U10 — Full gates and the tag (~no new code)

- Coverage floor 70% enforced in the vitest config; raise per-directory floors
  where the phases already exceed it.
- Full mutation run (`test:mutation`); the bar is ≥85% overall. Kill the
  survivors worth killing; file the rest in `TECH-DEBT.md` with reasons.
- A whole-upgrade review pass with the phase-reviewer agent over
  `git diff <pre-U0-tag>..HEAD`, then a retrospective; both feed fixes before
  the final commit.
- Version bump, tag, delete this file.

## Out of scope

Product work this plan must not absorb, wherever it gets tempting:

- Making `askClaude` async / supporting an API key (PLAN.md → Open).
- New sources, scoring changes, prompt tuning.
- Log rotation, Linux autostart, profile-from-CV.
- e2e tests against real Telegram — FoolProof parked its own `e2e/`; this
  project earns one only after a bug the units let through.
