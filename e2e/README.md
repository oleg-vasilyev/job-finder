# `e2e/` — a different world, and it stays outside

Units prove the pieces and mock everything around them. That is the right default
and it can never prove the bot works, because the one thing it refuses to run is
the whole thing. So this folder plays scenarios against a **real
`src/telegram-listener.ts` process** on a real SQLite file, with a fake Telegram
and a fake board on the other end.

Run it with `npm run e2e`. It is **not a gate yet** — it becomes one when the
scenarios have gone a while without failing for reasons of their own.

`npm run e2e:watch` plays the same scenarios in a browser tab: the chat on the
left, the board on the right, so a card can be seen leaving Review and arriving
in Applied. It paces the run so a person can read it — `E2E_PACE_MS=300` to
hurry it along, `E2E_OPEN=0` to leave the browser alone.

Ten scenarios, covering every button the bot puts in a chat, every state a job
passes through by hand, the search that finds them in the first place, and what
the bot does when the operator is not being reasonable:

| Scenario | What it plays |
|---|---|
| a search that finds jobs | `src/run.ts` against four fake boards: the filter, dedup, enrichment, scoring, the board, the packages, the digest |
| a job waiting in Review is approved | `/review`, Approve, the card moves, the approval card arrives |
| …is declined | Decline, the card is archived, the job is skipped, no package is built |
| a job with no package yet is approved | the whole build: the prompt, the folder, the PDF, the upload, the comments |
| a card dragged into Ready to approve is applied for | the board check notices unprompted, then Applied |
| an approval is cancelled with a reason | Cancel, the bot asks, a plain message answers, the reason lands on the card |
| the bot with nothing on the board | the empty column, `/help`, `/start`, a message that asks for nothing |
| a chat full of things the bot did not ask for | a bare `/add`, an unknown command, gibberish, an 8,000-character message, a dead link, a job it already has, a title carrying markup |
| a tap that came too late | the same button twice, then a button whose job row has been deleted |
| a question the operator answers with something else | a command sent where a cancellation reason was asked for, then the reason, then one message too many |

## The separation is structural, not a convention to remember

- It lives at the repository root — not in `src/`, not in `scripts/`. It has its
  own `tsconfig.json` and its own `vitest.e2e.config.ts`, so `npm test`, coverage,
  mutation and `eslint src scripts` cannot pick it up. `npm run e2e` is the only
  way in, and `npm run e2e:typecheck` is what type-checks it.
- **It imports nothing from `src/`.** Not a type, not a constant, not
  `copy.en.ts`. It knows the bot the way Telegram knows it: updates in, Bot API
  calls out. A harness that imported the copy table would assert a constant
  against itself. That is also why this folder uses **relative imports** — the `#`
  aliases are the app's, and this is not the app.
- Because it is outside `eslint src scripts`, the house rule against comments does
  not apply here. Explain the traps in place; there is no `PLAN.md` for a harness.

## What the bot talks to, and how each one is controlled

Seven outside worlds, and a scenario has to be able to predict all of them:

| World | How the scenario controls it |
|---|---|
| Telegram | `TELEGRAM_API_ROOT` → the world's own port |
| Trello | `TRELLO_API_ROOT` → the same port, under `/trello` |
| The job boards | `JOB_BOARDS_API_ROOT` → the same port, under `/boards` |
| Claude | a shim first on `PATH`, which is how `askClaude` finds the CLI |
| Chrome | a shim named outright by the scratch home's `chromePath` |
| Mail | `GMAIL_*` left empty, so the mail check logs "skipping" |
| playwright | not reached: no scenario yet uses a url a form scan recognises |

The two shims are reached differently because the bot reaches them differently,
and that is worth keeping straight: Claude is *looked up* (`spawnSync` with
`shell: true` and a bare `claude`), Chrome is *named* by a settings value. Only
the first can be shimmed through `PATH`.

Neither shim invents behaviour it was not asked for. The Claude one recognises
the prompts the scenarios send and **exits non-zero on any other** — a fake that
answers `{}` to anything turns a call nobody meant to make into a silently empty
package. Both append what they were given to a `.jsonl` in the home, so a
scenario can assert what the bot *asked* and not only what it did with the answer.

## The scratch home

`JOB_FINDER_HOME` points the bot at `data/e2e-home-<worker>/`: its settings, its
profile, its database, its `out/` and the two shims. It is inside the checkout —
under gitignored `data/` — but nothing outside it is written. The folder is
deleted whole before the first scenario, and `out/` and the shim logs are deleted
again before each one, so a scenario that asserts "one package folder" is not
counting the last scenario's.

That is not only tidiness. Before it existed the bot under test read the real
`config/settings.yaml` and `profile/profile.yaml`, so the score thresholds and CV
facts of whoever ran the gate were quietly part of every assertion. The profile in
here is deliberately *not* the shipped example: a scenario that finds "Nova" in a
cover letter has proof the bot read this file.

## One world per worker, and it outlives the file

A world is a port, a bot process and a home folder, all three named by
`VITEST_WORKER_ID`. `isolate: false` in the Vitest config is load-bearing: with
isolation the module registry is rebuilt per file, so the world would be created
again per scenario file and race itself for the port.

## Two rules that keep the fakes honest

- **A fake records; it never decides.** It stores what the bot sent, answers
  questions about it, and knows nothing about jobs. The moment it does, a scenario
  is asserting against a second implementation.
- **It must refuse everything the real one refuses.** The fake Telegram answers
  `400` for an edit to a message it has never seen, for a message past 4,096
  characters, and for `callback_data` past 64 bytes — because a bot that grows
  past one of those has to fail here, or it passes here and fails in a real chat.

## The trap that cost the first evening

**The schema is primed by a process that ends on its own** — `schema-primer.ts`
loads the app's `connection.ts` in a short-lived `node -e`. It used to be primed
by starting the listener and stopping it again, and on Windows the stop did not
always land inside its grace period. The surviving listener went on polling the
same fake, took the update meant for the next scenario, answered nothing, and the
failure looked exactly like a bot that had ignored `/review`. It failed maybe one
run in three.

Two things came out of that and both stayed: nothing is killed that can be asked
to exit instead, and `stop()` escalates `SIGTERM` → `SIGKILL` and **throws** if
the process is still there, rather than carrying on and hoping.

## The watch page, and why there is no hub

FoolProof proxies its worlds through a hub because several of them play at once
and each dies with its Vitest worker. Here `fileParallelism` is off, so there is
exactly **one** world and one port — and the only thing the hub was really buying
is that the page survives the run. So `watch-live.ts` does that directly: it
starts the watch server *before* the run, spawns Vitest as a child, and keeps
serving the last snapshot afterwards. The interesting moment is usually the last
one, and a page served from inside the run goes blank exactly then.

Three things it does on purpose:

- **The world pushes a whole snapshot after every verb**, rather than a stream of
  changes. A stream needs the page to be right about what it already had, and a
  page that misses one message is wrong until it is reloaded.
- **The page is read-only.** FoolProof lets you drive its chat by hand; that is a
  second way to reach the bot and a second thing to keep honest. This one only
  shows.
- **Nothing in the watch may fail a scenario.** `npm run e2e` sets no port, so
  every report is a no-op, and a page that has been closed must not become a
  rejected promise inside a verb.

Both ends refuse the browser cache — `cache-control: no-store` on every response
and `{ cache: "no-store" }` on every poll. And anything that writes into the feed
writes into `feedShown` too: leaving it empty pins a notice in place, because the
next good poll computes the same empty string and decides nothing changed. Both
are FoolProof's scars, inherited rather than re-earned.

## The search runs as its own process, and it must be spawned asynchronously

There is no chat command for a search — the bot starts one on a two-hour timer —
so `search-run.ts` spawns `src/run.ts` the way the scheduler does and waits for it
to exit. That makes a whole pipeline one step a scenario can assert after.

**`spawnSync` is what you must not use here.** The fake server runs inside this
Vitest process, so a synchronous spawn blocks the very event loop that is supposed
to answer the run's requests: the pipeline asks four boards for postings, nothing
replies, every request times out and the run is killed having collected nothing.
It cost a two-minute run and sixteen failing assertions that were one blocked
thread. `bot-process.ts` was always async; this one had to learn it.

## Settling: how a verb knows the bot has finished

Each verb waits until there are no pending updates *and* nothing has reached the
fake server for `QUIET_MS`. **Any** call counts, Trello's as much as Telegram's:
"quiet" has to mean the bot reached nothing at all, because it spends whole
stretches talking to the board with not one message sent. The Telegram-only
definition this replaced was an accident of Telegram having been the first fake,
and it would not survive a scenario that runs the search.

That belief holds only while the longest pause the bot takes inside one piece of
work is shorter than `QUIET_MS`. Two of those pauses are known and both were
measured rather than guessed:

- `/review` sleeps between cards, so `settling.ts` reads `REVIEW_THROTTLE_MS` out
  of the source as text and refuses to run if it has grown past the window. A
  silent coupling made loud.
- Building a package blocks on two subprocesses — `spawnSync` for Claude, then
  for Chrome — between moving the card and uploading the PDF. Measured at 213ms
  against a 600ms window. Real subprocesses, so it is the one number here that
  moves with the machine; if this folder ever starts flaking on a slow one, that
  gap is the first place to look.
