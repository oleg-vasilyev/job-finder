---
name: write-a-doc
description: Decide which job-finder document a fact belongs in, and how to add it without duplicating what another file already says. Use before editing README.md, PLAN.md, CLAUDE.md or TECH-DEBT.md — and whenever closing a phase that changed behaviour.
---

# Writing a document

Four documents, one job each. Putting a fact in the wrong one is not a tidiness
problem: it is how two files come to disagree, and then neither can be trusted.

| Document | Its job | Its reader |
|---|---|---|
| `README.md` | what the bot is, how to install and run it | someone arriving at the repository |
| `PLAN.md` | what the bot does and why — the pipeline, the settled decisions, what retries, the limits | someone asking why it behaves like that |
| `CLAUDE.md` | style, layering, testing, gates | someone about to change the code |
| `TECH-DEBT.md` | what is deliberately unfinished, each with its trigger | someone deciding what to do next |

## The dividing question

**Would this still be true if the bot were rewritten in Python?**

If yes it belongs in `PLAN.md` — the Bot API's limits, the pipeline, the
schema, what the boards actually answer with, what the bot decides unasked.

If no it belongs in `CLAUDE.md` — file naming, layers, aliases, how a spec is
mocked, what the lint enforces.

**A fact lives where its reason lives; the other file gets a pointer, never a
retelling.** When the two disagree, `PLAN.md` wins on behaviour and `CLAUDE.md`
wins on style.

## The line budget

`CLAUDE.md` has one — `SESSION_LINE_BUDGET` in `scripts/check-docs.ts`, which is
the number to read rather than a number to remember — and `npm run docs:check`
enforces it. That is what makes appending cost something.

**Count the headroom before writing, not after.** `npm run docs:check` ends with
`CLAUDE.md has N line(s) of budget left` on success, so the last green run
already told you. Skipping that costs a bounce per edit: write, fail the gate,
shave a line, fail again — which happened three times over to the paragraph
adding the sixth gate, and twice more the phase after, which is why the gate now
says the number instead of waiting to be asked.

**When a new rule pushes it over, move an old paragraph out rather than raising
the number.** A procedure goes to a skill in `.claude/skills/`. A behaviour goes
to `PLAN.md`. A deliberate gap goes to `TECH-DEBT.md`. Raising the budget is the
one edit that is never the answer, because the budget's whole purpose is to
force that choice.

The best candidate to displace is almost always a **retelling**: a paragraph that
summarises what a skill or `PLAN.md` already says in full. Cut it to a pointer and
the budget pays for itself — the six gates were listed in `CLAUDE.md` and in
`finish-phase`, and only one of those two was the place the reason lived.

## What `docs:check` verifies

Run by `npm run check`. It resolves every link and anchor between the four
documents, checks the feature list in `CLAUDE.md` against the real folders,
checks `README.md`'s script table against `package.json`, and holds `CLAUDE.md`
to its budget. A link to a heading that has been renamed is a build failure, so
rename a heading and fix its inbound links in the same edit.

## A comment is not a document

`domain/` and `render/` carry no comments — the lint enforces it. When you
delete one, it has to land somewhere:

- **A name** takes most of them. `SQL_TIMESTAMP_CHARS = "YYYY-MM-DD HH:MM:SS".length`
  says more than `19` with a sentence above it.
- **`PLAN.md`** takes a product fact: what a board answers with, what the bot
  decides on its own, why a threshold is where it is.
- **`TECH-DEBT.md`** takes a deliberate cost, with its trigger.

`io/` and `shared/` keep their comments, and that boundary is deliberate: a
platform note — why not `toISOString`, why a second IMAP client instead of a
retry — has no home in either document, and forcing it into one would lose it.

## Writing a `TECH-DEBT.md` entry

Every entry names the **trigger** — the thing that would make it worth doing.
Debt without a trigger is a list of regrets, and it never shrinks.

It is a to-do list, so an entry is **deleted** when done, not ticked. Nothing
there is a bug; a bug goes in the code or in a commit.
