# Tech debt

What is deliberately unfinished. Every entry names the **trigger** — the thing
that would make it worth doing — because debt without a trigger is just a list
of regrets. This is a to-do list, so an entry is **deleted** when it is done,
not ticked.

Nothing here is a bug. A bug goes in the code or in a commit, not in a document.

## The two API clients read their credentials at import

`shared/telegram/telegram-client.ts` and `shared/trello/trello-client.ts` build
their base URL and read `requireEnv` at module scope. Importing either one
therefore needs a complete `.env`, and there can only ever be one of each in a
process.

The upgrade planned to turn them into `createTelegramClient({ token, chatId })`
factories and dropped it: threading a constructed client through fifteen call
sites across five features would re-edit finished work, and the testability it
was bought for already arrives through the module stubs every spec mocks.

**Trigger:** something other than the setup wizard needs a client it can
configure — a second chat, a second board, or a live end-to-end run against a
throwaway bot. The wizard works around it today by talking to both APIs with
its own `fetch` (`setup/io/telegram-setup.ts`, `setup/io/trello-setup.ts`),
which is the duplication this would remove.

## The Trello comment cap lives in one feature

`application/io/card-comment.ts` truncates a comment to 15,000 characters
because Trello refuses one much longer. `board/` posts no comments today; the
moment it does, that number will be copied rather than shared.

**Trigger:** a second caller wanting to post a card comment. Then the cap and
the POST belong together in `shared/trello/`.

## `ingest/` is the one feature with no layers

Every other feature was split into `domain/`, `render/` and `io/`.
`features/ingest/fetch-job.ts` is still one file that fetches, parses four board
APIs and falls back to asking Claude to read an unknown page. Its `any`s are
gone, its parsing goes through `shared/parsing/parsed-values.ts`, and it now has
a spec — the shape is what is left.

The spec was the half worth buying first: it pins what each board's fields mean
and what a url no fetcher recognises does, which is what a split would have to
preserve. Splitting it is a rename with tests already in place, not a rewrite.

**Trigger:** a fifth board. Split it the way `sources/` was split: one parser
per board in `domain/`, the fetching in `io/`.

## Greenhouse descriptions decode entities before stripping tags

`sources/domain/ats-jobs.ts` runs `decodeEntities` and then `stripTags`, which
is the order the collector has always used. It costs a word: a posting that
writes `&lt;canvas&gt;` has that decoded to `<canvas>` and then removed as
markup, so "canvas" never reaches the scorer. `plainText()` in
`shared/text/html-text.ts` strips first for exactly this reason.

**Trigger:** a job that is scored wrongly because a stack word was eaten, or
any other reason to re-store descriptions. Switching the order changes what
gets written to the database, so it wants a reason and a re-scrape, not a
drive-by edit.

## Stryker cannot mutate the whole tree in one run

A bare `stryker run` does not finish. With `coverageAnalysis: "perTest"` and
every file in scope, its initial run instruments some five thousand mutants
against all 1800 tests and times out after twenty-odd minutes having produced
nothing. `npm run test:mutation:all` works around it by walking one feature
folder at a time — about a minute each — and summing the results, which is what
the single run would have reported.

So there are two scripts where there should be one, and the slice list in
`scripts/mutate-all.ts` is a second place that has to learn about a new feature
folder.

**Trigger:** a Stryker release, or a `dryRunTimeoutMinutes` and a machine, that
makes the single run viable. Then `mutate-all.ts` is deleted rather than
maintained.

## Linux has no autostart

Windows registers a scheduled task and macOS writes a launchd agent; on Linux
the bot is started by hand with `npm start`. `setup/autostart/index.ts` says so
rather than pretending, and refuses with the platform named.

**Trigger:** anyone running this on Linux. A systemd user unit is the missing
third implementation, and `index.ts` already has the slot for it.

Note what the specs can and cannot say about the two that exist: they pin the
commands and the plist, so a wrong flag or a dropped `--env-file` fails the
build. They cannot say whether `launchctl` accepts the agent, because that path
has still never run on a Mac — see PLAN.md's "Open".

## A cancellation the operator never explains stays armed forever

Tapping 🚫 Cancel arms `bot/io/chat/pending-cancel.ts` and the bot asks why. If
the operator never answers, nothing disarms it: a command is not taken as a
reason, so the next *plain* sentence they send — an hour later, about something
else entirely — becomes the cancellation reason and lands on the card as one.

The e2e scenario "a question the operator answers with something else" pins the
behaviour as it is, including the part that is only defensible while the gap is
short. It is not obviously wrong: forgetting the cancellation silently would be
its own surprise, and the operator can always fix the comment on the card.

**Trigger:** a cancellation comment that says something unrelated to the job. The
fix is a clock — expire the arming, and say so when a stale answer arrives — and
that is the first piece of state in this feature that would need one.

## `data/bot.log` never rotates

Megabytes a year, and nothing trims it. The bot appends and the supervisor
appends after a restart.

**Trigger:** the file passing a size that matters on the machine it runs on, or
the first time someone has to open it and cannot.

## One seam stays mocked, and it is deliberate

**playwright.** `form-fields-scan.ts` launches a real Chrome and evaluates a
script inside a real page; nothing short of a browser can say whether that script
finds the fields. Tens of seconds and a downloaded binary for a path that already
degrades safely — a failed scan is reported inside the card comment, not thrown.
A gate whose runtime people start avoiding costs more than it finds;
`scripts/tools.ts` is the right home.

**Trigger:** a form whose fields are read wrongly, or an ATS that changes its
markup. Then the fixture is a saved page, not a live one.

Two seams that used to be here are covered now, and both were closed the same
way — by making something receive what we send:

- **The multipart upload.** `fetch` is a `vi.fn` in every unit, so the `FormData`
  that `trelloAttachFile` builds was asserted by *having been constructed*. The
  fake board now receives it over HTTP and parses it back into a name, a type and
  a byte count ([uploaded-file.ts](e2e/fake-trello/uploaded-file.ts)). What that
  buys was measured rather than assumed: adding a default `content-type` header
  in `fetch-retry.ts` — a plausible edit, and one that would break every upload in
  production — leaves all 2,276 units green and fails seven e2e cases.
- **Chrome.** Not the binary, which is still nobody's fact to assert, but
  everything around it: the CV page is written, a shim named by `chromePath`
  produces the PDF, and the bytes on disk are the bytes that reach the card.
  `htmlToPdf` also learned to run a `.cmd`/`.bat` wrapper through a shell, which
  Node refuses to exec directly on Windows — that was a real `EINVAL` waiting for
  the first user who pointed `chromePath` at one.

The mail seam was a third and is covered too — `mail-samples/` run through the
real `mailparser` — because it was the one whose misreading changes a *decision*
rather than a display.

## Mutants that survive on purpose

The mutation gate leaves a handful alive in every phase. These are equivalent —
the mutated code behaves identically — and re-diagnosing them costs a full run
each time:

- The `if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)`
  guard at the foot of every entry file. A unit is never the process entry, so
  `if (false)` cannot be told apart from the original.
- Guards the type system needs and the runtime cannot reach: an `if (jobId)`
  after a regex whose only capture group is `(\d+)`, a `typeof x === "object"`
  before indexing a value that yields `undefined` either way.
- `?? ""` and `?? []` fallbacks whose replacement flows to the same result — a
  marker string that carries no job link, an array whose one element maps to
  `undefined`.
- A `$` anchor that is redundant under the `m` flag, and an env-var *name*
  whose blanking lands on the same fallback path.
- A mutant a later step absorbs. Loosening `\s*` to `\s` inside a LinkedIn card
  regex changes what is captured, and `collapseWhitespace` then makes the two
  results identical; filling RemoteOK's non-array fallback with junk changes
  nothing, because the guard that drops a posting with no title drops the junk
  too. These read as untested paths and are not: the assertion that would kill
  them would be asserting on an intermediate value the code does not expose.
- The `break` of the **last** case in a `switch`. Stryker empties the case body,
  and the last case falls out of the switch either way. The `break` stays
  because the next case added would need it.
- `||` swapped for `&&` between two guards fed by the same regex match. Either
  both capture groups are set or neither is, so `!a || !b` and `!a && !b` agree
  on every input the match can produce.
- A `{ ok: false }` emptied to `{}`. The field exists for the type; the code
  reads it as falsy either way. Same for the `?? ""` on an indexed read that
  `noUncheckedIndexedAccess` demands and the string can never produce.
- A `continue` that is the last thing a loop body does, inside an `else if`
  chain. Emptying the block still skips the branches below it, because they are
  alternatives rather than later statements — so the loop does the same thing.
- Arithmetic on `undefined`. `now - lastSentAt < WINDOW` is `false` when
  `lastSentAt` is undefined, since `NaN` compares false against everything —
  so dropping the `!== undefined` guard in front of it cannot be observed. The
  guard stays because it states the intent, not because it changes an outcome.

**Trigger:** none. They are recorded so the next full run does not chase them
again. Delete an entry only if the code around it changes shape.

## The mutation report calls some mutants Survived that the specs do kill

Five of the twelve survivors reported over one phase's diff were killed the
moment the same mutation was written into the file by hand and the spec run on
its own — the two `isFinal` mutants in `shared/http/fetch-retry.ts`, and the
three `requireEnv(env, "")` mutants in `shared/trello/trello-client.ts`. The
report has the right tests in `coveredBy` and says they all completed without a
failure; the trello ones are static, and Stryker even logs `Ran all tests for
this mutant` beside them. So the reported score is a floor, not the number, and
a survivor has to be confirmed before a test is written for it — writing one
against a mutant the suite already kills is how a spec grows an assertion that
guards nothing.

Confirming is cheap and worth doing for every survivor in a file the phase
wrote: patch the mutation in, run only that spec, revert. Seven phases later the
count is twelve — the last one a ternary in `parsed-values.ts` whose replacement
five separate tests fail on — and the two obvious hypotheses are dead: they turn up in pure
functions with plain specs — no fake timers, no module-scope work, nothing
mocked. Nor is it only predicates: a string literal replaced with `""` did it
too, in a spec that asserts on that exact string. The only pattern left is that
every one of the eleven was reported by a run that mutated **several files at
once**; a single-file `--mutate` has not produced one yet, which is the next
thing to test. One narrowed run since then agreed with the wide one mutant for
mutant, so it is not evidence either way — the pattern needs a wide run whose
survivor list a narrow one then contradicts.

**Trigger:** a phase where the confirmation step changes the verdict on
something that matters, or a Stryker release that names this in its changelog.
Until then the manual check costs a minute and is the reason the numbers in the
commit messages are honest.

---

# Code review — 2026-08-06

A full-tree review pass (every file in `src/`, `scripts/` and the config
tree). The ledger above records deliberate gaps; this section records what the
review *found* — bugs included, at the owner's request. Each entry names the
file; delete an entry when it is fixed. Items already documented above are not
repeated.

## Major

- Nothing outstanding. The one entry here — a machine-local settings file said
  to be in the published history — was wrong, and the way it was wrong is worth
  keeping: `git log --all` finds a commit the published branches cannot reach.
  The file left the tree in `209c7e2` and a local `filter-branch` took it out of
  the history a day later, before the first push; `origin/main`'s reflog starts
  at the post-rewrite tip. **Reachability from a pushed ref is the question, not
  presence in `--all`** — `git log <ref> --full-history -- <path>` answers it.

## Minor — bugs

- Nothing outstanding: what the review listed here is fixed.

## Minor — conventions

- One assertion left: the `result` field of a Telegram envelope. Its `ok`,
  `description` and `error_code` are coerced; what `result` holds depends on
  the method called, so it is the caller's to say — and the callers read it
  through `toUpdates`-shaped helpers rather than field by field.
- `shared/repository/connection.ts` opens the DB (and `mkdirSync`) at module
  scope — the same import-time pattern as the two API clients in the ledger
  above, and it belongs to that entry rather than to this list: the trigger is
  the same, and the workaround is the same dynamic import the setup wizard
  already uses.

## Minor — tests

- Nothing outstanding: what the review listed here is fixed. Two caps are still
  spelled in a spec rather than imported (`SCORING_DESC_CHARS`, and the 120 the
  three collectors each truncate an error to) — their source declares them
  privately, and a spec restating a private cap is the spec's own statement of
  the contract rather than a duplicate of a shared one.
