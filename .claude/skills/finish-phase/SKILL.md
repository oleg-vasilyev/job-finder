---
name: finish-phase
description: Run the release ritual that closes a development phase in job-finder — the six gates (check, coverage, mutation, smoke, diff review, retrospective) and what the phase's final commit message has to say. Use when a phase is being wrapped up, a release is being cut, or the user asks whether the code is releasable.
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

Read `git diff <phase-start>..HEAD` against this project's own rules, not against
general taste — the whole diff at once, not the individual commits, because a rule
breaks across commits more often than inside one. The **`phase-reviewer`**
subagent exists for exactly this pass.

**Stop editing before you launch it.** The reviewer reads files, not a snapshot,
so a tree that moves under it produces findings against code that no longer exists
and a report that has to be re-checked line by line before it can be trusted. Land
the fixes, get `npm run check` green, *then* review. Spend the waiting on read-only
work — a report, the retrospective's counting — never on "one small fix that seems
free because the agent is out".

**Launch it in the background, so that filling the wait is the easy path.** A
blocking review makes idling the default and the counting an afterthought: this
gate has been run with five minutes spent watching it, by someone who had just
read the sentence above. Gate 6's evidence is all read-only and all available
while the reviewer is out, so start the counting the moment the agent is away.

**The brief names paths, never purposes.** Say which files to read; do not say what
each one is for. A reviewer told "`mail-verdict.ts` — turns the model's answer into
a decision" judges the name against that sentence and passes it; the same reviewer
given only the path opens the file cold and says whether the name predicts the
exports.

**Run any rule the phase itself introduced against the phase's own diff, first.**
A new rule is at its least believed by the person who just wrote it, because they
are still holding the reasoning that made it obvious. Apply it, then test it, then
commit it — in that order.

**Then ask what shape of the same mistake the rule cannot see, and grep the whole
tree for that shape once.** A lint rule catches the syntax somebody thought of:
`project/named-states` knows a comparison and a `case` clause and does not know an
argument, so a bare state string passed to a function runs over cleanly every time.
The grep is one command, and it is the only thing that looks at the code the rule
was written to protect rather than at the diff.

Ask of every touched file:

- Does it still read as a skeleton — the idea before the detail?
- Is every closed union dispatched with `switch`, not a chain of `if`?
- Is there a user-facing string outside the owning feature's `copy.en.ts`?
- Does every stub sit beside its subject, or beside its only consumer when the
  subject is someone else's code?
- Shown only the basename, could you guess the exports? A name that states the
  file's topic rather than its contents passes every other test and fails this one.
- Does anything reaching the app from outside get coerced rather than cast?

### 6. A retrospective on how the phase was carried out

Gate 5 judges the diff; this one judges what producing it cost — rework, gates run
twice, subagents briefed too thinly to be useful. Load the **`retrospective`**
skill and answer its five questions with counts, then land each lesson as a rule
somewhere durable. It runs **before the final commit**, while the transcript that
is its evidence still exists.

## Scaling the ritual to the change

The six gates are not negotiable. What the phase *produces around them* is, and
the default was written for a phase that changes a contract. A **small** phase —
one that stays inside a single feature folder, adds no repository method, changes
no schema and no `shared/` type — earns a shorter path:

| | Small phase | Contract-changing phase |
|---|---|---|
| `PLAN.md` | untouched unless behaviour changed | a section: states, refusals, the reasons |
| `README.md` | untouched | a row in the script table if a command changed |
| `CLAUDE.md` | untouched | edited only when a *rule* changed |
| `TECH-DEBT.md` | untouched | an entry only if something is actually owed |
| Gates | all six, mutation over the diff | all six, mutation over the diff |

The test rules do not bend: every file still gets a spec, because that is what
holds the mutation score up and it is the cheapest part to write. What bends is
prose about a change that has nothing new to say.

The judgement call is honest sizing, so name the size **before** starting, in one
line, and let the user shrink it.

**A plan agreed is a plan authorised.** When a multi-phase plan has been approved,
run every phase of it — including the ones the plan called "next" — without
stopping to ask whether to continue. A phase boundary is a place to *report*, not
a place to seek permission that was already given. What still justifies stopping
is short and does not grow: an irreversible or outward-facing action, a product
decision with two defensible answers (which belonged in the planning round), or a
real blocker. "Shall I do the next phase?" is none of those.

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

## Habits, each of which cost a phase to learn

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
- **Guess nothing that was the user's to decide.** Anything they will *look at* —
  a wording, a layout, the size of a phase, **which knobs a settings file
  exposes** — gets asked rather than picked. Two guesses are cheaper to make than
  one question and cost more than five of them. Naming the guess in the sizing
  line is not the same as asking: a phase here shipped "only the pipeline
  interval goes into settings" as a decision taken, and the answer was all three,
  which cost four edits redone. The set of things made configurable is the
  product decision *inside* a configurability phase, so it is the one to put in
  the question rather than in the summary.
- **A guard written on top of an existing coercion is half dead until you read
  the coercion.** `asInterval` opened with `!Number.isFinite(value)` over a value
  `asNumber` had already replaced with a finite fallback — a branch nothing could
  reach, written because the helper's contract was assumed rather than opened.
  Read the helper first; the alternative is a mutant the gate reports and you
  then have to re-diagnose.
- **Patch a file with the Edit tool, never with a `node -e` or `sed` string
  replacement** — and when you are deliberately breaking something to prove a gate
  fails, put a `grep` for the change in the *same* command as the test run. These
  files are CRLF on Windows, so a JS replacement containing `\n` matches nothing
  and returns the file unchanged, silently. It has cost two sessions: once a lint
  zone that never landed and was caught only because the probe failed to fail, once
  a `console.log("patched")` that was printed unconditionally and led to a wrong
  conclusion about a Node default.
- **A mass rewrite goes in a script written to a file**, run with `node`, anchored
  on syntax rather than on a name. Replacing `fooBar(` blindly also rewrites
  `describe("fooBar()")`.

## What delegation actually costs

A subagent never saves tokens — it starts cold and re-reads the subject, the skill
and the spec that are already in your context. It buys two things: room in your own
window, and wall-clock while you work on something disjoint. So the policy is not
"delegate the mechanical work":

- **The review pass is the one that always pays.** You cannot review your own work
  by reading it again; a fresh reader finds the sentence you wrote, re-read and
  approved.
- **Delegate transcription only when your context is the scarce resource** — after
  a compaction, or with one clearly coming. With room to spare it is cheaper to
  type the specs than to brief someone to type them.
- **Never delegate against a subject that is not settled.** Delegation multiplies
  the cost of rework: a placement decision you would fix in five minutes yourself
  costs a whole second agent.
- **Freeze the paths an agent was given.** Moving or renaming the files it is
  writing into is the same mistake one level up, and it spends the agent's last
  turn on stale mocks.
- **Tell each agent to run only its own files.** A brief ending "run the folder"
  makes the agent report your half-finished edits as its failures.
- **An agent that has stalled twice has produced what it is going to produce.**
  Take what landed on disk and finish the rest yourself — but check what landed
  before redoing it, because an interrupted agent may finish after you looked.
