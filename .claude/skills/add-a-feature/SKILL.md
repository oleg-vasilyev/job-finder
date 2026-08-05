---
name: add-a-feature
description: Add a new feature folder to job-finder — the three layers, the two places a feature is named, the subpath alias, and the lint zone that fences it off. Use when adding a command, a screen, a collector or a pipeline stage that is not part of an existing feature, or when changing which feature owns what.
---

# Adding a feature

A feature is a folder you can delete. Removing it must leave the rest compiling
and passing; adding one must not require editing another one. That is checked
by deleting one — see CLAUDE.md, which records what happened when `digest/` was
removed.

Name the folder after **what the user gets**, not after an internal noun.
`digest/` is what arrives in the chat; `scoring/` is what happens to a job.
A folder called `utils/`, `core/` or `pipeline/` is a bucket, and buckets are
what the file-naming rules were curing.

## 1. The folder

```
src/features/<name>/
  <name>.ts       or <name>-feature.ts — the composition root
  copy.en.ts      every string this feature shows a user
  domain/         the pure core — no framework, no I/O, no clock
  render/         state in, text out; still pure
  io/             the impure edge: fetch, IMAP, Playwright, spawn, Telegram
```

A layer folder exists only when the feature has something of that kind. A
collector with nothing to render has no `render/`.

The entry point is a table of contents: it names the steps and delegates. If
opening it shows you an implementation rather than an idea, the steps belong in
the layers. `mail/mailmon.ts`, `board/board.ts` and `setup/steps.ts` are the
reference shape.

## 2. The alias, in `package.json`

Every import in `src/` is a `#` alias, even for a sibling. Add the subpath under
`"imports"`:

```json
"#<name>/*": "./src/features/<name>/*"
```

Nothing else declares it — there is no build step and no `paths` in
`tsconfig.json` to keep in step.

## 3. The lint zone, in `eslint.config.js`

Add the folder name to the `FEATURES` array. That is the whole edit: the zones
are **generated** per feature × layer, so one entry gives you the purity of
`domain/` and `render/`, the ban on comments in both, the downward-only imports,
and the ban on importing another feature.

`bot` is the one exemption — it orchestrates the others by design, so it may
import them. If you are about to add a second exemption, the thing you are
building is orchestration, and it belongs in `bot/`.

### Then prove the zone fires

**A zone is not finished until a deliberate violation has been shown to fail the
lint.** Seven of nine zones in this repository once linted clean while being
incapable of firing at all, and they looked exactly like zones with nothing to
report.

Two traps, both silent:

- A `no-restricted-imports` **`group:`** pattern is matched with gitignore
  syntax, where a line starting with `#` is a *comment*. Every `#alias/**` ban
  written as a group is a rule that can never match. Write alias bans as
  `regex:`.
- Flat config **replaces** a rule rather than merging it. The most specific
  block for a file must carry every pattern that should apply to it, which is
  why the blocks are generated rather than written out.

To prove it: append an illegal import to a file in the new feature, run
`npx eslint <that file>`, confirm the message, revert. Do this for each rule the
zone is supposed to carry — purity, the layer direction, and independence.

## 4. Where the feature is named

Two places, and both are composition roots that are *supposed* to know the
roster:

- `src/run.ts` — if the feature is a stage of one search pass.
- `src/features/bot/io/scheduler.ts` — if it runs on a timer or answers a
  command.

Nothing else may import it. If a third file needs to, what it needs belongs in
`shared/`.

## 5. Copy, from the first line

Every string a user can read goes in `copy.en.ts` — including the separator a
`render/` file joins two of them with.

**A copy function interpolates; it never decides.** Choosing between `1 search`
and `2 searches` is a `render/` job (`digest/render/search-tally.ts` is the
pattern) and the copy function takes the finished fragment. The reason is
mechanical rather than tidy: a decision made inside the copy table is compared
against itself, so no spec can catch it choosing wrongly.

The one deliberate exception is the CV's own section headings
(`application/render/cv-html.ts`). They follow the *job's* language, chosen per
job by the tailoring, which is a different axis from the bot's interface
language — so they are not interface copy at all.

## When behaviour differs per OS

Write one file per platform behind a shared interface and pick it in a single
`index.ts` — `setup/autostart/` is the pattern, with `windows.ts`, `macos.ts`
and a named refusal for everything else. A table of candidate paths
(`setup/io/chrome.ts`) is the lighter version of the same idea.

Only macOS is written blind: it has never run on a Mac, so those code paths
print every command before running it, and their spec pins what gets written
rather than what the OS makes of it.

## 6. Specs, beside the code

Every file gets a `*.spec.ts` next to it, and every mockable dependency gets a
`*.stub.ts` next to *its* subject. See the `write-a-spec` skill. A feature
carries its own tests out of the door with it, which is what makes it deletable.
