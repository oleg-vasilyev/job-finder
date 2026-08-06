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
wrote: patch the mutation in, run only that spec, revert. Both hypotheses worth
starting from are about the two things these five have in common and the seven
honest survivors did not — fake timers with a hand-rolled `settled()` helper,
and module-scope code that runs at import rather than inside a test.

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

### `chrome-pdf` decides success by file existence alone

`shared/chrome-pdf/chrome-pdf.ts` never checks `result.status`. If Chrome
exits non-zero while a PDF from a previous render sits at `pdfPath` (re-running
packaging into an existing dir), a stale PDF is attached as if fresh. Check
the exit status as well as existence.

### Model-echoed ids are trusted on database writes

Two places take an id from a Claude reply and write to whatever row it names:
`scoring/io/score-batch.ts` (`jobs.saveScore(result.id, …)` also resets
`status`, including rows in `applied`/`interview`), and `mail/mailmon.ts`
(`matched_job_id` is looked up via `jobs.byId` without checking it belongs to
the `activeJobs` offered in the prompt). Since job descriptions and mail
bodies are attacker-authorable text embedded in those prompts, prompt
injection has a concrete write path to the board and the `status` column.
Validate the returned id against the batch/list that was sent.

### A failed Trello attach is skipped forever, and the user is told all is well

`application/package.ts` persists `savePackageDir` *before*
`attachPackageToCard`; `presentForApproval` skips `makePackage` whenever
`package_dir` is set. One failed attach (any Trello error, or the "no PDF"
throw) means the card never gets the PDF/comment/column move on any retry,
while the approval card still says the materials are on the card. Persist the
dir only after the attach, or track the attach separately.

### `syncBoard` has no per-row isolation and `run.ts` no catch around it

`board/board.ts` publishes rows in a plain loop; one failed Trello POST or one
row with corrupt `score_json` (`toScoreAnalysis` throws — its spec pins it)
aborts the pass, and in `run.ts` that also skips `makePackages`,
`runs.record` and the digest. The poisoned row is returned by
`readyForBoard()` again next pass, so boarding wedges permanently. Contrast
`makePackages`, which try/catches per job.

### `collectAll`'s insert loop is unguarded and the remotive parser feeds it crash rows

`sources/collect.ts` wraps only `collect()`; the `jobs.insert(job)` loop is
outside the try. `fingerprint()` falls back to `new URL(job.url).hostname`,
which throws on the empty url that `remotive-jobs.ts` deliberately lets
through (`url: String(job.url ?? "")` — the spec enshrines it). One malformed
feed item crashes the whole pass after collection. Guard the insert loop
per job, and drop url-less postings in the parser as remoteok already does.

### The poll loop spins hot when Telegram answers `ok:false`

`bot/io/scheduler.ts` destructures `result` from `getUpdates` without checking
the envelope, notes success, and returns without sleeping. On a 401 (revoked
token) or 409 (second instance) the `while (true)` in `telegram-listener.ts`
hammers the API with no backoff and no alert — `noteSuccess` actively clears
the failure record. The 10 s backoff covers only thrown network errors, and
the spec never mocks a refusal.

### A stuck package spams two messages per minute, forever

`bot/io/chat/flows.ts` (`watchReadyToApprove`) sends `copy.dragged` and runs
`presentForApproval` for every not-yet-notified card each board check
(60 s interval). A persistent packaging failure (Chrome missing, CLI failing)
re-sends "Dragged into…" plus "could not prepare" every minute indefinitely.
The `alerts` dedup machinery exists in the same feature and is unused here.

### `form-scan` asserts the model's JSON, bypassing its own failure path

`application/io/form-scan.ts` does `parseJsonReply(...) as FormAnswer[]`. A
non-array reply parses fine and crashes later in `formScanComment` — outside
the try/catch that exists to turn failures into the "fill manually" comment.
No comment is posted, the approval card is never sent, and the job re-spends a
browser launch and a model call every pass. Same class: `as Tailoring` in
`package.ts` and `io/card-attachment.ts` — a reply missing a field crashes
mid-package leaving a half-written folder. Coerce like `toCvProfile` does.

### The setup wizard can destroy working credentials

Three interacting faults. `setup/io/env-file.ts` does not strip quotes, while
Node's `--env-file` does — a hand-quoted `TOKEN="…"` runs the bot fine but
fails the wizard's probe, and `connectTelegram`/`connectTrello` react by
*blanking* the stored values. `trello-setup.ts` `credentialsWork()` returns
`false` on any network error, so running setup offline wipes a valid key and
token with "Trello rejected the credentials". And `runSetup` lets exceptions
escape with no catch — a stale `TRELLO_BOARD_ID` makes `readBoard()` throw on
every subsequent run (that one value is never blanked), dead-ending the wizard
until `.env` is edited by hand.

### Two personal files are committed despite being gitignored

`config/settings.yaml` (real ATS watchlist, personal title filter, local
Chrome path) and `.claude/settings.local.json` (Windows username in absolute
paths, session UUID, machine permission grants) are tracked in git; the
`.gitignore` entries do not untrack them. `git rm --cached` both.

### Untrusted text reaches prompts with no data/instruction boundary

Scraped job descriptions (`scoring/render/scoring-prompt.ts`,
`application/render/package-prompt.ts`), scraped form labels
(`render/form-answers-prompt.ts`), fetched pages (`ingest/fetch-job.ts`, where
the raw URL is interpolated into a `<page url="…">` attribute and can break
out of it) and mail bodies (`mail/render/classifier-prompt.ts`, whose verdict
moves Trello cards) are all interpolated verbatim. Combined with the
unvalidated ids above this is the review's main security seam. State in each
prompt that tagged content is data, and validate everything echoed back.

## Minor — bugs

- `shared/repository/sqlite-repository.ts`: `findByUrl` builds `LIKE` patterns
  without an `ESCAPE` clause, so `%`/`_` in URLs are wildcards (`job_1`
  matches `jobX1`); `existsFromLinkedIn`'s `%/jobs/view/${id}%` also matches
  longer ids sharing a prefix. False "already stored" answers suppress
  ingestion.
- `shared/text/html-text.ts`: `decodeEntities` misses `&#x…;` hex, `&apos;`,
  `&nbsp;`, uses `fromCharCode` (mangles astral codepoints), and decodes
  `&amp;` first so `&amp;lt;` double-decodes; `stripTags` leaves
  `<script>`/`<style>` *contents* and breaks on `>` inside attribute values.
- `shared/claude-cli/json-reply.ts`: trailing prose after unfenced JSON still
  reaches `JSON.parse` and throws; a ``` fence inside a JSON string truncates
  the reply. `claude-cli.ts` `JSON.parse(...) as ClaudeEnvelope` crashes with
  an unrelated TypeError if the CLI prints `null`.
- `shared/repository/schema.ts`: `addColumnUnlessAlreadyThere` swallows
  *every* error, not just duplicate-column — a locked DB surfaces later as
  a confusing `no such column`.
- `shared/repository/job-fingerprint.ts`: `new URL(job.url)` fallback throws
  on malformed urls, escaping out of `jobs.insert` (see the collectAll entry).
- `shared/telegram/telegram-client.ts`: `callTelegram` never checks `res.ok`
  before `res.json()` — a 502 HTML page becomes a bare `SyntaxError`, which
  `alert-policy.ts` then misreads as non-transient and alerts immediately;
  `text.slice(0, MESSAGE_CHARS)` can split a surrogate pair at the cap.
- `shared/config/derive-config.ts`: an invalid user regex in `settings.yaml`
  throws a raw `SyntaxError` at import time with no hint which pattern.
- `bot/domain/text-route.ts`: the route regexes are case-insensitive but
  `URL_IN_TEXT` is not — `HTTPS://…` routes to AddUrl, `urlIn` returns null,
  and `dispatch.ts`'s `urlIn(text)!` smuggles null into `addJobByUrl`.
- `bot/io/warnings/alerts.ts`: `lastSentAt` is recorded *before* the send; a
  failed delivery suppresses the alert for six hours exactly when Telegram is
  flaky.
- `bot/io/scheduler.ts`: `offset` is advanced before `dispatcher.handle`
  resolves, so a throw inside handling permanently confirms (drops) the
  update.
- `mail/io/inbox.ts`: the 25-mail cap is applied before the `wasProcessed`
  filter — processed-but-unseen mail crowds out new mail, and a >25 burst in
  one cycle starves the overflow until it ages out; `client.search` is called
  without `{uid: true}` yet the fallback dedup key is `uid-${…}` built from a
  *sequence number*, which shifts on expunge.
- `mail/mailmon.ts`: a mail whose index the classifier omits is re-fetched and
  re-classified every 20 minutes for three days, then silently lost.
- `application/domain/scannable-form-url.ts`: both rewrites append after any
  query string (`…?utm=x/apply`), so query-carrying lever/ashby URLs scan the
  wrong page.
- `application/io/form-fields-scan.ts`: `label[for="${id}"]` without
  `CSS.escape` — one exotic field id throws and degrades the whole scan.
- `application/package.ts` + `flows.ts`: on retry after a failed approval
  send, the form-answers comment is posted again (no dedupe, unlike the
  package comment), plus another Chrome launch and model call per pass;
  `jobs.byId(job.id)!` non-null assertion.
- `sources/domain/ats-jobs.ts`: `new Date(createdAt as number).toISOString()`
  throws on garbage, and the catch discards the entire board's postings.
- `sources/domain/remotive-jobs.ts`: `sourceId: String(job.id)` stores the
  literal `"undefined"`; url-less rows pass through (see Major).
- `sources/domain/linkedin-description.ts`: lazy capture stops at the first
  `</div>`, truncating descriptions with nested divs.
- `sources/io/remotive-source.ts`: no per-search catch — one failed search
  discards the other searches' results (siblings catch per slug/page).
- `ingest/fetch-job.ts`: `trimmed.split("?")[0]` strips the query from every
  URL, breaking `?gh_jid=…`-style postings before any fetcher runs.
- `setup/io/chrome.ts`: `writeChromePath` silently no-ops when the
  `chromePath:` line is absent yet setup reports success; `$` in the path is
  active in the replacement string.
- `scripts/mutate-all.ts`: the `--mutate` override drops
  `stryker.config.json`'s exclusions, so the shared slice mutates four files
  no other gate counts, depressing the summed score.
- `scripts/mutate-changed.ts`: `stryker.status ?? NOTHING` maps a spawn
  failure to exit 0 — the gate reports success with the diff unmutated
  (`tools.ts` does `?? 1` correctly).
- `scripts/start-bot-hidden.ps1`: resolves node at task start (unlike the
  visible variant which bakes the path at registration); a logon-time PATH
  without node fails before log redirection, leaving no trace in `bot.log`.

## Minor — conventions

- Coerce-never-assert violations outside the majors:
  `remotive-jobs.ts`/`remoteok-jobs.ts` (`as … []` on API JSON),
  `scoring/score.ts` (`JSON.parse as ScoreResult`, unbounded `score`, can
  serve a stale verdict after a failed re-score), `board/io/board-lists.ts`,
  `bot/io/chat/flows.ts` (`as Array<{id}>`), telegram/trello envelopes,
  `setup/io/project-files.ts` (`yaml.parse("")` → null → TypeError instead of
  the "profile still example" report), `logger.ts` (`as Level` cast).
- Named-states re-spellings: `scoring/domain/score-routing.ts`
  (`"scored" | "archived"` vs `JobStatus`), `flows.ts`/`callbacks.ts`
  (`"scored"`, `"skipped"`; `JobStatus.Declined` is used nowhere — drift),
  `scripts/close-job.ts` (`"closed"`, unlinted because named-states covers
  only `src/`), `application/domain/tailoring.ts` (`"en" | "ru"` vs
  `CvLanguage`), `form-scan.ts` (re-spells every `FormScan` literal), and the
  callback action names `approve/decline/done/cancel` spelled in three files
  across two features with no shared table.
- Source names (`"linkedin-guest"`, `"remotive"`, `"remoteok"`) are spelled in
  the registry, in each parser, and in `sqlite-repository.ts` SQL — a rename
  silently kills enrichment.
- Copy outside `copy.en.ts`: `application/render/cv-html.ts` `HEADINGS` (both
  locales hardcoded), `setup/autostart/{windows,macos,index}.ts` user-facing
  `say(...)` strings, `scripts/close-job.ts` Trello comment,
  `digest/render/search-tally.ts` joins copy with a literal separator.
- `shared/logging/logger.ts` reads `process.env.LOG_LEVEL` directly (env.ts is
  the stated single reader).
- `repository-contract.ts`: `status: string` on `setStatus`/`saveScore`/
  `JobRecord` — the closed `JobStatus` union exists and is not used, which is
  what lets every re-spelling above compile.
- `shared/repository/connection.ts` opens the DB (and `mkdirSync`) at module
  scope — same import-time pattern as the two clients in the ledger above,
  but not listed there.
- `.env.example` misses `LOG_LEVEL` and `DB_PATH`, both read by the app.
- `eslint.config.js` `REACHES_THE_WORLD` omits `sqlite-repository.ts`,
  `connection.ts`, `config/env.ts`, `config/profile-file.ts`, `logger.ts` — a
  `domain/` file importing the repository passes lint; by the project's own
  standard these zones are unfinished, and `setup/io/project-files.ts`
  `countStoredJobs` is a live violation (dynamic-imports the connection and
  runs raw SQL — the one SQL outside `sqlite-repository.ts`).
- The PostToolUse hook lints only `src/`; `scripts/*.ts` skip the at-edit
  lint, and the `.ps1` files are commented despite the no-comments rule
  claiming `scripts/` (rule needs a stated file-type exemption or wider
  enforcement).
- `DESCRIPTION_CHARS = 8000` re-declared in `row-records.ts`,
  `linkedin-job-page.ts` and again in specs instead of importing
  `shared/jobs/description-cap.ts`; `TitleFilter` interface declared twice;
  `fetch-retry.ts` re-implements `sleep` inline; `ingest/fetch-job.ts`
  `clean()` re-implements the html-text helpers (copying the `&amp;`-first
  flaw); two list-by-name lookups (`board/domain/list-lookup.ts` vs
  `trello-client.listIdByName`); the error-truncation cap exists twice in
  `bot/io/chat/` under two names.

## Minor — tests

- `telegram-listener.ts` — the third entry point — has no spec; a
  `registerCommands` throw at startup kills the listener and nothing pins it.
- `application/io/form-fields-scan.ts` has no spec and no playwright stub —
  the only unspecced source file in its feature; not in the ledger above.
- Hand-written `vi.mock` factories where the stub rule demands stubs:
  `run.spec.ts` (six feature entry points, none has a stub),
  `collect.spec.ts` (`title-filter`, a `shared/` module with no stub).
- Specs re-declare caps as local consts (`DESCRIPTION_CHARS`,
  `SCORING_DESC_CHARS`) instead of importing them — a cap change fails them
  spuriously or lets a "fixed" copy stop guarding.
- `scheduler.spec.ts` never mocks a `{ok:false}` refusal — the busy-loop bug
  above is unpinned; `fetch-retry.spec.ts` "should cap each attempt" asserts
  only that a signal exists; `chrome-pdf.spec.ts` has no non-zero-exit case;
  `project-files.spec.ts` never imports `countStoredJobs`.
- The ~25-line `JobRecord` fixture builder is copy-pasted across eight
  application/board specs — a schema change is eight edits.
