---
name: finish-phase
description: Run the release ritual that closes a development phase in job-finder — the five gates (check, coverage, mutation, smoke, diff review) and what the phase's final commit message has to say. Use when a phase is being wrapped up, a release is being cut, or the user asks whether the code is releasable.
---

# Finishing a phase

A phase is done when the code is *releasable*, not when it works.

**Say how big the phase is before starting it**, in one line, so it can be
argued down. A phase inside one feature folder that adds no repository method
and changes no `shared/` type does not owe a `PLAN.md` section or a
`TECH-DEBT.md` entry. A phase over 1000 lines across two unrelated surfaces is
two phases; split it and let each carry its own message.

## The gates

Run them in this order. Each one is cheap to run and expensive to skip.

### 1. `npm run check`

Lint, typecheck, `docs:check`, tests. Everything must be green — not "green
except". The docs gate is part of this: a claim in CLAUDE.md or README that has
gone stale fails the build now.

### 2. Coverage

`npm run test:coverage`. The report lands under `reports/`. A file added this
phase with no spec beside it is the finding, not the number.

### 3. Mutation over the phase's diff

```bash
MUTATE_AGAINST=<the phase's base> npm run test:mutation:changed
```

About a minute. It breaks below 85%. The full run (`npm run test:mutation`)
happens once before a tag, not per phase.

Read the survivors before writing a single test — the `write-a-spec` skill has
the three usual causes, and `TECH-DEBT.md` lists the equivalent mutants already
diagnosed. Chasing one of those costs a full run and produces a test that
asserts nothing.

Two things about running it by hand:

- **`--mutate` on the command line replaces the whole `mutate` array in
  `stryker.config.json`, negations included.** `--mutate "src/features/x/**/*.ts"`
  therefore mutates the specs and stubs as well, and reports a score tens of
  points below the truth. Always append the excludes:
  `--mutate "<pattern>,!src/**/*.spec.ts,!src/**/*.stub.ts"`.
- **The full run does not complete in one go.** With `coverageAnalysis: "perTest"`
  and every file in scope, Stryker's initial run instruments every mutant
  against all 1800 tests and times out after twenty-odd minutes, having produced
  nothing. Run it a slice at a time — one feature folder, then `shared/`, then
  the entry files — and sum the results. `TECH-DEBT.md` has the entry.

### The blind spot between coverage and mutation

The two gates do not overlap the way they look like they do, and five files sat
at 0% for eight phases in the gap. **Mutation on the diff skips files with no
spec beside them** — deliberately, so a phase that only touches import lines is
not scored against tests nobody wrote. **Coverage is a whole-tree number**, and
83% overall comfortably hides five collectors at zero.

So neither gate ever says "this file has no spec". `npm run test:mutation:all`
now does, for the whole tree — it names what it could not measure and refuses
to report a total that quietly leaves something out. Between full runs, the
list is one line:

```bash
for f in $(find src -name "*.ts" ! -name "*.spec.ts" ! -name "*.stub.ts"); do [ -f "${f%.ts}.spec.ts" ] || echo "$f"; done
```

Most of what comes back is fine — type-only modules, `copy.en.ts` tables, a
`while (true)` around two calls. What is not fine is a file with branching
behaviour, and that is the list worth reading.

**An aggregate that skips a slice is worse than a missing number.** The script
deletes the report before each slice and fails if none appears, because the
version that did not do this scored `shared/` four times and turned a 90% tree
into a reported 93%. Any script that sums per-run reports needs the same guard.

### 4. A smoke of whatever entry point changed

Not the tests again — the real thing, at the smallest safe scale. What is safe:

- importing an entry module against a scratch `DB_PATH`
- building `createBot()` **without** calling `.start()`
- running the wizard with stdin closed, which makes it print its "open a real
  terminal" message and exit

What is **not** safe unattended, and needs the user to ask for it: starting the
listener (it long-polls, consumes updates, and acts on real Telegram and Trello),
or running the wizard for real (it writes `.env` and creates Trello boards).

### 5. A review pass over the whole diff

Read the phase's diff against this project's own rules, not against general
taste. The `phase-reviewer` subagent does this; give it the diff range and the
rules it should hold the code to.

## A new gate is not finished until it has been shown to fail

Whatever the gate is — a lint zone, a docs check, a coverage floor — break
something on purpose, watch it complain, put it back. A gate that has never
fired is indistinguishable from a gate with nothing to report, and this
repository shipped seven lint zones that could not fire at all, plus a
`docs:check` whose first real run caught a document lying about itself.

The proof is cheap: append an illegal import, add a link to a heading that does
not exist, raise the floor to 95%. Each is one command and one revert.

## The commit message

**The subject says what changed, and carries no phase tag.** `P5c:` and `U24:`
are in the history because the early phases were numbered; the number told a
reader nothing the subject did not, and the counter went stale the moment the
branch it counted was merged. Write the subject as the change itself — "Read
the phase from its own table", "Refuse a broken query instead of dressing it as
data".

The numbers go in it. Last line:

```
check ok, mutation NN.NN% on diff
```

Above that, prose — what changed and *why it was worth changing*, in the same
voice as the documents. A phase that found something (a rule that never fired, a
premise that had expired, a name meaning two different things) should say so:
that is the part a future reader cannot reconstruct from the diff.

Record a scope decision explicitly. Something dropped, deferred or split needs
its reason in the message and, if it survives the phase, an entry in
`TECH-DEBT.md` with the trigger that would make it worth doing.

## Four habits, each of which cost a phase to learn

- **Settle every signature that crosses a layer before the first `Write`** —
  what a repository method returns, what a transition carries. Re-deciding one
  afterwards costs every file that already spoke it.
- **A new path that bypasses an old one inherits its obligations.** Before
  replacing a call, list what the old path did *besides* the obvious thing — a
  cleanup, a sweep, a refusal — and say for each whether the new one still does
  it. Noticing a side effect and filing it as minor is not that check.
- **Read a gate's report; never re-run a gate to see its output again.**
  Everything lands under `reports/`, including the mutation JSON, which can be
  read for survivor locations without re-running Stryker.
- **Mechanical work goes to a subagent on a cheaper model.** Writing specs from
  a settled design is transcription; a cross-feature hazard is not. The brief
  must be complete, because the agent starts cold.
