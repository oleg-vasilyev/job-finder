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

## Autostart has no specs on either platform

`setup/autostart/windows.ts` and `setup/autostart/macos.ts` shell out to
`schtasks` and `launchctl`. Both are covered by the step that uses them
(`setup/steps.spec.ts` drives a stubbed `autostart`), but neither implementation
is exercised.

**Trigger:** a bug in either, or the third implementation. Linux has none at
all today — `npm start` by hand works, and a systemd user unit is the missing
piece.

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

**Trigger:** none. They are recorded so the next full run does not chase them
again. Delete an entry only if the code around it changes shape.
