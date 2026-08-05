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

## `ingest/` is the one feature with no layers and no specs

Every other feature was split into `domain/`, `render/` and `io/` with a spec
beside each file. `features/ingest/fetch-job.ts` is still one 160-line file
that fetches, parses four board APIs and falls back to asking Claude to read an
unknown page. Its `any`s are gone and its parsing goes through
`shared/parsing/parsed-values.ts`, but the shape is untouched.

It was left alone on purpose: it is reached only from `/add <url>` in the chat,
it changes rarely, and the four board formats are the kind of thing a spec
pins in place without making it any more correct.

**Trigger:** the next real change to it — a fifth board, or a bug in one of the
four. Split it the way `sources/` was split: one parser per board in `domain/`,
the fetching in `io/`.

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

## `data/bot.log` never rotates

Megabytes a year, and nothing trims it. The bot appends and the supervisor
appends after a restart.

**Trigger:** the file passing a size that matters on the machine it runs on, or
the first time someone has to open it and cannot.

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
- Arithmetic on `undefined`. `now - lastSentAt < WINDOW` is `false` when
  `lastSentAt` is undefined, since `NaN` compares false against everything —
  so dropping the `!== undefined` guard in front of it cannot be observed. The
  guard stays because it states the intent, not because it changes an outcome.

**Trigger:** none. They are recorded so the next full run does not chase them
again. Delete an entry only if the code around it changes shape.
